const express = require('express');
const router = express.Router();
const { ObjectId } = require('mongodb');
const { flexibleAuth } = require('../middleware/flexible-auth');

// Get all jobs
router.get('/', async (req, res) => {
    try {
        const { limit = 20, sort = 'postedAt_desc' } = req.query;
        const sortOption = sort === 'postedAt_desc' ? { postedAt: -1 } : { postedAt: -1 };
        
        const jobsCollection = req.app.locals.jobsCollection;
        const jobs = await jobsCollection
            .find()
            .sort(sortOption)
            .limit(parseInt(limit))
            .toArray();
        
        res.json(jobs);
    } catch (error) {
        console.error('Error fetching jobs:', error);
        res.status(500).json({ error: 'Failed to fetch jobs' });
    }
});

// Get a specific job
router.get('/:id', async (req, res) => {
    try {
        const jobId = req.params.id;
        const jobsCollection = req.app.locals.jobsCollection;
        const job = await jobsCollection.findOne({ _id: new ObjectId(jobId) });
        
        if (!job) {
            return res.status(404).json({ error: 'Job not found' });
        }
        res.json(job);
    } catch (error) {
        console.error('Error fetching job:', error);
        res.status(500).json({ error: 'Failed to fetch job' });
    }
});

// Create a new job (protected route)
router.post('/', flexibleAuth, async (req, res) => {
    try {
        const { title, company, location, salary, type, description, requirements, benefits } = req.body;
        
        const newJob = {
            title,
            company,
            location,
            salary,
            type,
            description,
            requirements: requirements || [],
            benefits: benefits || [],
            postedBy: (req.user?.email || req.decoded?.email),
            postedAt: new Date().toISOString(),
            isActive: true,
            applicationCount: 0
        };

        const jobsCollection = req.app.locals.jobsCollection;
        const result = await jobsCollection.insertOne(newJob);
        const savedJob = { ...newJob, _id: result.insertedId };
        
        res.status(201).json(savedJob);
    } catch (error) {
        console.error('Error creating job:', error);
        res.status(500).json({ error: 'Failed to create job' });
    }
});

// Update a job (protected route - only job poster can update)
router.put('/:id', flexibleAuth, async (req, res) => {
    try {
        const jobId = req.params.id;
        const jobsCollection = req.app.locals.jobsCollection;
        
        const job = await jobsCollection.findOne({ _id: new ObjectId(jobId) });
        if (!job) {
            return res.status(404).json({ error: 'Job not found' });
        }

        if (job.postedBy !== (req.user?.email || req.decoded?.email)) {
            return res.status(403).json({ error: 'Not authorized to update this job' });
        }

        const updatedJob = await jobsCollection.findOneAndUpdate(
            { _id: new ObjectId(jobId) },
            { $set: req.body },
            { returnDocument: 'after' }
        );

        res.json(updatedJob.value);
    } catch (error) {
        console.error('Error updating job:', error);
        res.status(500).json({ error: 'Failed to update job' });
    }
});

// Delete a job (protected route - only job poster can delete)
router.delete('/:id', flexibleAuth, async (req, res) => {
    try {
        const jobId = req.params.id;
        const jobsCollection = req.app.locals.jobsCollection;
        
        const job = await jobsCollection.findOne({ _id: new ObjectId(jobId) });
        if (!job) {
            return res.status(404).json({ error: 'Job not found' });
        }

        if (job.postedBy !== (req.user?.email || req.decoded?.email)) {
            return res.status(403).json({ error: 'Not authorized to delete this job' });
        }

        await jobsCollection.deleteOne({ _id: new ObjectId(jobId) });
        res.json({ message: 'Job deleted successfully' });
    } catch (error) {
        console.error('Error deleting job:', error);
        res.status(500).json({ error: 'Failed to delete job' });
    }
});

// Apply for a job (protected route)
router.post('/:id/apply', flexibleAuth, async (req, res) => {
    try {
        const { resumeUrl, coverLetter } = req.body;
        const jobId = req.params.id;
        const jobsCollection = req.app.locals.jobsCollection;
        const jobApplicationsCollection = req.app.locals.jobApplicationsCollection;

        // Check if job exists
        const job = await jobsCollection.findOne({ _id: new ObjectId(jobId) });
        if (!job) {
            return res.status(404).json({ error: 'Job not found' });
        }

        // Check if user already applied
        const existingApplication = await jobApplicationsCollection.findOne({
            jobId: jobId,
            userEmail: (req.user?.email || req.decoded?.email)
        });

        if (existingApplication) {
            return res.status(400).json({ error: 'You have already applied for this job' });
        }

        const application = {
            jobId: jobId,
            userEmail: (req.user?.email || req.decoded?.email),
            userName: (req.user?.name || req.decoded?.name || req.user?.email || req.decoded?.email),
            resumeUrl,
            coverLetter: coverLetter || '',
            status: 'Pending',
            appliedAt: new Date().toISOString()
        };

        const result = await jobApplicationsCollection.insertOne(application);
        
        // Update job application count
        await jobsCollection.updateOne(
            { _id: new ObjectId(jobId) },
            { $inc: { applicationCount: 1 } }
        );

        const savedApplication = { ...application, _id: result.insertedId };
        res.status(201).json({ message: 'Application submitted successfully', application: savedApplication });
    } catch (error) {
        console.error('Error submitting application:', error);
        res.status(500).json({ error: 'Failed to submit application' });
    }
});

// Get applications for a job (protected route - only job poster can view)
router.get('/:id/applications', flexibleAuth, async (req, res) => {
    try {
        const jobId = req.params.id;
        const jobsCollection = req.app.locals.jobsCollection;
        const jobApplicationsCollection = req.app.locals.jobApplicationsCollection;
        
        const job = await jobsCollection.findOne({ _id: new ObjectId(jobId) });
        if (!job) {
            return res.status(404).json({ error: 'Job not found' });
        }

        if (job.postedBy !== (req.user?.email || req.decoded?.email)) {
            return res.status(403).json({ error: 'Not authorized to view applications for this job' });
        }

        const applications = await jobApplicationsCollection
            .find({ jobId: jobId })
            .sort({ appliedAt: -1 })
            .toArray();
            
        res.json(applications);
    } catch (error) {
        console.error('Error fetching applications:', error);
        res.status(500).json({ error: 'Failed to fetch applications' });
    }
});

// Get user's applications (protected route)
router.get('/user/applications', flexibleAuth, async (req, res) => {
    try {
        const jobApplicationsCollection = req.app.locals.jobApplicationsCollection;
        const jobsCollection = req.app.locals.jobsCollection;
        
        const applications = await jobApplicationsCollection
            .find({ userEmail: (req.user?.email || req.decoded?.email) })
            .sort({ appliedAt: -1 })
            .toArray();

        // Get job details for each application
        const applicationsWithJobDetails = await Promise.all(
            applications.map(async (application) => {
                const job = await jobsCollection.findOne({ 
                    _id: new ObjectId(application.jobId) 
                });
                return {
                    ...application,
                    jobDetails: job
                };
            })
        );
        
        res.json(applicationsWithJobDetails);
    } catch (error) {
        console.error('Error fetching user applications:', error);
        res.status(500).json({ error: 'Failed to fetch applications' });
    }
});

module.exports = router; 