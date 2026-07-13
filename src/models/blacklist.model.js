import mongoose from "mongoose";


const blacklisttokenSchema =new mongoose.Schema({
    token:{
        type:String,
        required:[true,'token is required to be added into blacklist.']
    }
},{
    timestamps:true
})

const tokenBlacklistModel = mongoose.model('blacklistTokens',blacklisttokenSchema)

export default tokenBlacklistModel;