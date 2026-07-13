import express from 'express'
import authUser from '../middlewares/auth.middleware.js'
import interviewController from '../controller/interview.controller.js'
import { upload } from '../middlewares/file.middlerware.js'


const interviewRouter =express.Router()

/**
 * @routes POST  /api/interview/
 * @description  Generate new interview report on basis of user's self description, resume pdfd and job description
 * @access Private
 */

interviewRouter.post('/',authUser, upload.single('resume'), interviewController.generateInterviewReportController)


/**
 * @routes GET  /api/interview/report/:interviewId
 * @description  Get interview report by interviewId
 * @access Private
 */
interviewRouter.get('/report/:interviewId',authUser, interviewController.getInterviewReportByIdController)


/**
 * @routes GET  /api/interview/reports
 * @description  Get all interview reports of logged in user
 * @access Private
 */
interviewRouter.get('/reports',authUser, interviewController.getAllInterviewReportsController)


/** 
 * @routes Post /api/interview/resume/:interviewReportId
 * @description  Generate resume pdf based on user's self description and job description
 * @access Private
 */
interviewRouter.post('/resume/pdf/:interviewReportId',authUser, interviewController.generateResumePdfController)

export default interviewRouter