

import mongoose from 'mongoose'


const AccountSchema = new mongoose.Schema({
    user : {type : mongoose.Schema.Types.ObjectId, ref : "User" ,required:true },
    platform : {type:String , enum :["twitter","linkedin","Facebook","instagram","facebook_page","linkedin_page","instagram_business"],required:true}
    ,handle:{type:String,required:true}
    ,zernioAccountId : {type:String},
    accessToken:{type:String},
    refereshToken:{type:String},
    tokenExpiredAt:{type:Date},
    status:{type:String,enum:["connected","Disconnected"],default:"connected"},
    avatarUrl:{type:String}
},{timestamps:true})


export const Account = mongoose.model("Account",AccountSchema); 