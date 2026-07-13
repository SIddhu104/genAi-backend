import { Router } from "express";
import { getMeController, loginController, logoutController, registerController } from "../controller/auth.controller.js";
import authUser from "../middlewares/auth.middleware.js";


const authRouter =Router()

/**
 *  @routes Post  api/auth/register 
 *  @description  Register new user
 *  @access Public
 */

authRouter.post('/register',registerController)

/**
 *  @routes POST api/auth/login
 * @description login user with email and password
 * @access Public
 */
 
authRouter.post('/login',loginController)

/**
 * @routes GET api/auth/logout
 * @description Blacklist the token after logout and clear from cokie
 * @access Public
 */
authRouter.get('/logout',logoutController)


/**
 * @routes GET api/auth/get-me
 * @description get the current logged in user details
 * @access Private 
 */

authRouter.get('/get-me',authUser,getMeController)

export default authRouter;
