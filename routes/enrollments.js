const express = require('express');
const router = express.Router();
const { ObjectId } = require('mongodb');
const { flexibleAuth } = require('../middleware/flexible-auth');

// Check if a user is enrolled in a course
router.get('/check', flexibleAuth, async (req, res) => {
    try {
        const { courseId } = req.query;
        const userEmail = req.decoded?.email || req.user?.email;
        
        if (!courseId) {
            return res.status(400).json({ error: 'Course ID is required' });
        }

        const enrollment = await req.app.locals.enrolledUsersCollection.findOne({ 
            userEmail, 
            courseId 
        });
        
        res.json({ isEnrolled: !!enrollment });
    } catch (error) {
        console.error('Error checking enrollment:', error);
        res.status(500).json({ error: 'Failed to check enrollment status' });
    }
});

// Get available seats for a course
router.get('/seats/:courseId', async (req, res) => {
    try {
        const { courseId } = req.params;
        
        // Get course details
        const course = await req.app.locals.coursesCollection.findOne({ 
            _id: new ObjectId(courseId) 
        });

        if (!course) {
            return res.status(404).json({ error: 'Course not found' });
        }

        // Get total enrollments
        const totalEnrollments = await req.app.locals.enrolledUsersCollection.countDocuments({ 
            courseId 
        });

        // Use default of 50 seats
        const totalSeats = 50;
        const availableSeats = totalSeats - totalEnrollments;

        res.json({ 
            totalSeats,
            availableSeats: Math.max(0, availableSeats),
            isFull: availableSeats <= 0
        });
    } catch (error) {
        console.error('Error checking available seats:', error);
        res.status(500).json({ error: 'Failed to check available seats' });
    }
});

// Enroll a user in a course
router.post('/', flexibleAuth, async (req, res) => {
    try {
        const { courseId, enrolledAt } = req.body;
        const userEmail = req.decoded?.email || req.user?.email;

        if (!courseId || !userEmail) {
            return res.status(400).json({ error: 'Course ID and user email are required' });
        }

        const enrolledUsersCollection = req.app.locals.enrolledUsersCollection;
        const enrolledCoursesCollection = req.app.locals.enrolledCoursesCollection;
        const coursesCollection = req.app.locals.coursesCollection;

        // Check if user is already enrolled
        const existingEnrollment = await enrolledUsersCollection.findOne({
            userEmail,
            courseId
        });

        if (existingEnrollment) {
            return res.status(400).json({ error: 'User is already enrolled in this course' });
        }

        // Check enrollment limit (max 3 courses)
        const userEnrollmentsCount = await enrolledUsersCollection.countDocuments({ userEmail });
        
        if (userEnrollmentsCount >= 3) {
            return res.status(400).json({ error: 'You cannot enroll in more than 3 courses at the same time' });
        }

        // Get course details
        const course = await coursesCollection.findOne({ _id: new ObjectId(courseId) });
        if (!course) {
            return res.status(404).json({ error: 'Course not found' });
        }

        // Check if course has available seats
        const currentEnrollments = await enrolledUsersCollection.countDocuments({ courseId });
        const maxSeats = course.seats || 10; // Default to 10 seats if not specified

        if (currentEnrollments >= maxSeats) {
            return res.status(400).json({ error: 'No seats available for this course' });
        }

        // Create enrollment records
        const enrollment = {
            userEmail,
            courseId,
            enrolledAt: enrolledAt || new Date().toISOString(),
            status: 'active'
        };

        await enrolledUsersCollection.insertOne(enrollment);
        await enrolledCoursesCollection.insertOne(enrollment);

        const availableSeats = maxSeats - currentEnrollments - 1;

        res.status(201).json({
            message: 'Successfully enrolled in the course',
            availableSeats,
            enrollment
        });
    } catch (error) {
        console.error('Error enrolling in course:', error);
        res.status(500).json({ error: 'Failed to enroll in course' });
    }
});

// Remove enrollment
router.delete('/', flexibleAuth, async (req, res) => {
    try {
        const { courseId } = req.body;
        const userEmail = req.decoded?.email || req.user?.email;

        if (!courseId) {
            return res.status(400).json({ error: 'Course ID is required' });
        }

        // Delete from both collections
        const result = await Promise.all([
            req.app.locals.enrolledUsersCollection.deleteOne({ userEmail, courseId }),
            req.app.locals.enrolledCoursesCollection.deleteOne({ userEmail, courseId })
        ]);

        if (result[0].deletedCount === 0) {
            return res.status(404).json({ error: 'Enrollment not found' });
        }

        res.json({ message: 'Successfully removed enrollment' });
    } catch (error) {
        console.error('Error removing enrollment:', error);
        res.status(500).json({ error: 'Failed to remove enrollment' });
    }
});

module.exports = router; 