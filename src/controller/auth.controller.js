import userModel from "../models/user.model.js";
import bcrypt from "bcryptjs";
import jwt from 'jsonwebtoken'
import tokenBlacklistModel from "../models/blacklist.model.js";
/**
 *  @name registerController
 *  @description  register new user expect, username ,password, email in request body
 *  @access Public  
 */
const registerController=async(req,res)=>{

 const {username, email, password} =req.body

 if(!username || !email || !password){
     return res.status(400).json({
        message:'Please provide username, email and password. '
     })
 }

  const  isUserExist = await userModel.findOne({
     $or:[{username},{email}]
  })
  if (isUserExist){

    // Is user already exist.
    return res.status(400).json({
        message:'❌ Account already exist with this email and username.'
    })
  }

  const hashPassword = await bcrypt.hash(password,10)

  const newUser = await userModel.create({
    username,
    email,
    password:hashPassword 
  })

  const token =await jwt.sign(
  { 
    id:newUser._id, 
    username:newUser .username
  },
  process.env.JWT_SECRET_KEY,
  {
    expiresIn:'1d'
  }
  )

  res.cookie('token', token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    maxAge: 24 * 60 * 60 * 1000 // 1 day
  })

  res.status(201).json({
    message:'User Register Successfully✅.',
    token,
    user:{
      id:newUser._id,
      username:newUser.username,
      email:newUser.email
    } ,

  })
   
}

/**
 * @name loginController
 * @description login existing user
 * @access Public
 */

const loginController =async(req,res)=>{

  const {email,password} =req.body
  const user =await userModel.findOne({email})

  if(!user){
    return res.status(404).json(
      {
        message:'User not found.'
      }
    )
  }

  const isPasswordvalid = await bcrypt.compare(password,user.password)

  if(!isPasswordvalid){
    return res.status(404).json(
      {
        message:'User not found.'
      }
    )
  }


 const token =await jwt.sign(
  { 
    id:user._id, 
    username:user.username
  },
  process.env.JWT_SECRET_KEY,
  {
    expiresIn:'1d'
  }
  )

  res.cookie('token', token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    maxAge: 24 * 60 * 60 * 1000 // 1 day
  })

  res.status(200).json({
    message:'user loggged in successfully✅.',
    token,
    user:{
      id:user._id,
      username:user.username,
      email:user.email
    }  
  
  })
}

/**
/**
 * @routes  logoutController
 * @description Blacklist the token after logout and clear from cokie
 * @access Public
 */

const logoutController =async(req,res)=>{
   const token  =req.cookies?.token

   if(token){
    await tokenBlacklistModel.create({ token })
   }

   res.clearCookie("token", {
     httpOnly: true,
     secure: true,
     sameSite: 'none'
   })

   res.status(200).json({
    "message":"User logged out successfully."
   })
}



/**
 * @routes getMeController
 * @description get the current logged in user details.
 * @access Private
*/

const getMeController =async(req,res)=>{
   const user =await userModel.findById(req.user.id)  

     if (!user) {
      return res.status(404).json({
         message: "User not found"
      })
   }


  //  res.json({
  //   message:"User details fetch successfully"
  //  })

   return res.status(201).json({
    message: "User details fetched successfully",
    user:{
      id:user._id,
      username:user.username,
      email:user.email,

    }
   })
}

export  {registerController,loginController,logoutController,getMeController};