const Listing = require("../models/listing");
const mbxGeocoding = require('@mapbox/mapbox-sdk/services/geocoding');
const categories = Listing.schema.path("category").enumValues;
const ExpressError = require("../utils/ExpressError.js");
const mapToken = process.env.MAP_TOKEN;
const geocodingClient = mbxGeocoding({ accessToken: mapToken });

module.exports.index = async (req,res)=>{
    const {category, sort, search} = req.query;

    if(category !== undefined && !categories.includes(category)){
        throw new ExpressError(400, "Invalid listing category");
    }
    const filter = category ? {category} : {};

    let allListings = await Listing.find(filter);

    if(search && typeof search === "string"){
        const searchText = search.trim().toLowerCase();
        allListings = allListings.filter((listing)=>{
            return (listing.title || "").toLowerCase().includes(searchText) ||
                (listing.location || "").toLowerCase().includes(searchText) ||
                (listing.country || "").toLowerCase().includes(searchText);
        });
    }

    if(sort === "trending" && !category){
        // Trending uses the average of the reviews for each listing.
        await Listing.populate(allListings, {path: "reviews"});
        allListings = allListings.filter((listing)=>{
            if(listing.reviews.length === 0) return false;
            const total = listing.reviews.reduce((sum, review)=>sum + review.rating, 0);
            return total / listing.reviews.length >= 4;
        });
    }
    res.render("listings/index.ejs",{allListings, category, sort, search: typeof search === "string" ? search.trim() : ""});
}

module.exports.renderNewForm = async(req,res)=>{
    res.render("listings/new.ejs",{categories});
}

module.exports.showListing = async (req,res)=>{
    let {id} = req.params;
    const listing = await Listing.findById(id).populate({path: "reviews", populate:{path: "author",},}).populate("owner");
    if(!listing){
        req.flash("error", "This listing does not exist!");
        return res.redirect('/listings');
    }
    res.render("listings/show.ejs",{listing});
}

module.exports.createListing = async (req,res,next)=>{
        let response = await geocodingClient.forwardGeocode({
            query: req.body.listing.location,
            limit: 1,
        })
        .send()

        let url = req.file.path;
        let filename = req.file.filename;
        const newListing = new Listing(req.body.listing);
        newListing.owner = req.user._id;
        newListing.image = {url,filename};
        newListing.geometry = response.body.features[0].geometry;
        let savedListing = await newListing.save();
        console.log(savedListing);
        req.flash("success", "New Listing Created!");
        res.redirect("/listings");
}

module.exports.renderEditForm =  async (req,res)=>{
    let {id} = req.params;
    const listing = await Listing.findById(id);
    if(!listing){
        req.flash("error", "This listing does not exist!");
        return res.redirect('/listings');
    }
    let orgImgUrl = listing.image.url;
    orgImgUrl = orgImgUrl.replace("/upload","/upload/w_250");
    res.render("listings/edit.ejs",{listing, orgImgUrl, categories});
}

module.exports.updateListing =  async (req,res)=>{
    let {id} = req.params;
    let listing = await Listing.findByIdAndUpdate(id,{...req.body.listing},{runValidators: true});
    if(typeof req.file != "undefined"){
        let url = req.file.path;
        let filename = req.file.filename;
        listing.image = {url,filename};
        await listing.save();
    }
    req.flash("success", "Listing Updated!");
    res.redirect(`/listings/${id}`);
}

module.exports.destroyListing =  async (req,res)=>{
    let {id} = req.params;
    let deletedListing = await Listing.findByIdAndDelete(id);
    console.log(deletedListing);
    req.flash("success", "Listing Deleted!");
    res.redirect("/listings");
}
