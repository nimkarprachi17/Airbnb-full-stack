const mongoose = require("mongoose");
const initData = require("./data.js");
const geometry = require("./geometry.json");
const Listing = require("../models/listing.js");
const User = require("../models/user.js");

async function initDB(){
    await mongoose.connect("mongodb://127.0.0.1:27017/wanderlust");
    const owner = await User.findOne();
    if(!owner){
        throw new Error("Create a user before initializing sample listings.");
    }
    const listings = initData.data.map((listing)=>({
        ...listing,
        owner: owner._id,
        geometry: geometry[listing.title]
    }));

    // Check every listing before deleting the old collection.
    for(const listing of listings){
        await new Listing(listing).validate();
    }
    await Listing.deleteMany({});
    await Listing.insertMany(listings);
    console.log("Data was initialised");
}

initDB().catch((error)=>{
    console.error(error);
    process.exitCode = 1;
}).finally(()=>mongoose.disconnect());
