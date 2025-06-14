const express = require('express');
const router = express.Router();

// Check if a user is enrolled in a course
router.get('/check', async (req, res) => {
    try {
        const { userEmail, courseId } = req.query;
        
        if (!userEmail || !courseId) {
            return res.status(400).json({ error: 'User email and course ID are required' });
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

// Enroll a user in a course
router.post('/', async (req, res) => {
    try {
        const { userEmail, courseId, enrolledAt } = req.body;

        if (!userEmail || !courseId) {
            return res.status(400).json({ error: 'User email and course ID are required' });
        }

        // Check if already enrolled
        const existingEnrollment = await req.app.locals.enrolledUsersCollection.findOne({ 
            userEmail, 
            courseId 
        });
        
        if (existingEnrollment) {
            return res.status(400).json({ error: 'User is already enrolled in this course' });
        }

        // Create new enrollment
        const enrollment = {
            userEmail,
            courseId,
            enrolledAt: enrolledAt || new Date().toISOString()
        };

        await req.app.locals.enrolledUsersCollection.insertOne(enrollment);
        res.status(201).json({ message: 'Successfully enrolled in the course' });
    } catch (error) {
        console.error('Error enrolling in course:', error);
        if (error.code === 11000) {
            res.status(400).json({ error: 'User is already enrolled in this course' });
        } else {
            res.status(500).json({ error: 'Failed to enroll in the course' });
        }
    }
});

// Remove enrollment
router.delete('/', async (req, res) => {
    try {
        const { userEmail, courseId } = req.body;

        if (!userEmail || !courseId) {
            return res.status(400).json({ error: 'User email and course ID are required' });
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