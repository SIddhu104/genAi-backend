import jwt from "jsonwebtoken";
import tokenBlacklistModel from "../models/blacklist.model.js";


const authUser=async(req,res,next)=>{
  const token =req.cookies.token

  if(!token){
     return res.status(401).json({
        message:'Token not provided'
     })

    } 

    const isTokenBlacklist =await tokenBlacklistModel.findOne({
        token
    })

    if (isTokenBlacklist){
        return res.status(204).json({
            message:"Token is Invalid."
        })
    }

    try {
        const decoded=  await  jwt.verify(token,process.env.JWT_SECRET_KEY)
        req.user = decoded
        next()

    } catch (error) {
        return res.status(401).json({
            message:'Token is Invalid'
        })
    }
}

export default authUser;