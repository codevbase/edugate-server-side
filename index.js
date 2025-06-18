const express = require('express')
const cors = require('cors')
const jwt = require('jsonwebtoken')
const cookieParser = require('cookie-parser')
const dotenv = require('dotenv')
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb')
const enrollmentsRouter = require('./routes/enrollments')
const jobsRouter = require('./routes/jobs')
const { firebaseAuth, verifyFirebaseAuth, verifyFirebaseToken } = require('./firebase-auth')
const { flexibleAuth } = require('./middleware/flexible-auth')

const app = express()
const port = process.env.PORT || 3000
dotenv.config()

// Middleware
app.use(express.json())
app.use(cors({
    origin: [
        'http://localhost:5173', // Development
        'https://edugate-e6d9f.web.app', // Production frontend (Firebase)
        'https://edugate-client-side-inpsm5481-codevbases-projects.vercel.app', // Alternative production URL
        'https://edugate-client-side.vercel.app' // New production URL
    ],
    credentials: true, // Allow credentials for cookies, authorization headers, or TLS client certificates
    allowedHeaders: ['Content-Type', 'Authorization'],
}))
app.use(cookieParser())



const verifyToken = (req, res, next) => {   
    const token = req?.cookies?.token || req.headers.authorization?.split(' ')[1];
    if (!token) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    jwt.verify(token, process.env.JWT_ACCESS_SECRET, (err, decoded) => {
        if (err) {
            return res.status(403).json({ error: 'Forbidden' });
        }
        req.decoded = decoded; // Attach user info to request
        next();
    });
}

// MongoDB connection URI
const uri = `mongodb+srv://${process.env.MONGODB_USER}:${process.env.MONGODB_PASSWORD}@cluster0.ditclnu.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

async function run() {
    try {
        // Connect the client to the server
        await client.connect();
        console.log("Connected to MongoDB successfully");

        const usersCollection = client.db('EduGateDB').collection('edugate-users');
        const coursesCollection = client.db('EduGateDB').collection('edugate-courses');
        const enrolledUsersCollection = client.db('EduGateDB').collection('edugate-enrolled-users');
        const enrolledCoursesCollection = client.db('EduGateDB').collection('edugate-enrolled-courses');
        const jobsCollection = client.db('EduGateDB').collection('edugate-jobs');
        const jobApplicationsCollection = client.db('EduGateDB').collection('edugate-job-applications');

        // Make collections available to routes
        app.locals.enrolledUsersCollection = enrolledUsersCollection;
        app.locals.enrolledCoursesCollection = enrolledCoursesCollection;
        app.locals.coursesCollection = coursesCollection;
        app.locals.jobsCollection = jobsCollection;
        app.locals.jobApplicationsCollection = jobApplicationsCollection;

        // Create indexes
        await enrolledUsersCollection.createIndex({ userEmail: 1, courseId: 1 }, { unique: true });
        await enrolledCoursesCollection.createIndex({ userEmail: 1, courseId: 1 }, { unique: true });
        await jobsCollection.createIndex({ companyEmail: 1, title: 1 }, { unique: true });
        await jobApplicationsCollection.createIndex({ jobId: 1, userEmail: 1 }, { unique: true });

        // Insert sample jobs if none exist
        const sampleJobs = [
            {
                title: "Senior Web Developer",
                company: "Tech Solutions Inc.",
                location: "Remote",
                type: "Full-time",
                salary: "$80,000 - $120,000",
                description: "We are looking for an experienced web developer to join our team. The ideal candidate should have strong experience with React, Node.js, and MongoDB.",
                requirements: [
                    "5+ years of experience in web development",
                    "Strong knowledge of React and Node.js",
                    "Experience with MongoDB and REST APIs",
                    "Excellent problem-solving skills"
                ],
                postedAt: new Date().toISOString(),
                applications: []
            },
            {
                title: "UI/UX Designer",
                company: "Creative Design Studio",
                location: "Dhaka",
                type: "Full-time",
                salary: "$70,000 - $90,000",
                description: "Join our creative team as a UI/UX designer. You'll be responsible for creating beautiful and intuitive user interfaces for web and mobile applications.",
                requirements: [
                    "3+ years of UI/UX design experience",
                    "Proficiency in Figma and Adobe Creative Suite",
                    "Strong portfolio showcasing web and mobile designs",
                    "Experience with user research and testing"
                ],
                postedAt: new Date().toISOString(),
                applications: []
            },
            {
                title: "Full Stack Developer",
                company: "Innovation Labs",
                location: "Bashundhara",
                type: "Full-time",
                salary: "$90,000 - $130,000",
                description: "We're seeking a Full Stack Developer to help build and maintain our cloud-based applications. Experience with modern web technologies is required.",
                requirements: [
                    "4+ years of full stack development experience",
                    "Proficiency in JavaScript, Python, and SQL",
                    "Experience with cloud platforms (AWS/Azure)",
                    "Strong understanding of software architecture"
                ],
                postedAt: new Date().toISOString(),
                applications: []
            }
        ];

        const existingJobs = await jobsCollection.countDocuments();
        if (existingJobs === 0) {
            await jobsCollection.insertMany(sampleJobs);
            console.log('Sample jobs inserted successfully');
        }


        //JWT token related Endpoints 
        app.post('/jwt', async(req, res)=>{
            const { email } = req.body; 

            const user = { email }

            const token = jwt.sign(user, process.env.JWT_ACCESS_SECRET, {expiresIn: '15d'})

            // Set the token as a cookie
            res.cookie('token', token, {
                httpOnly: true,
                // secure: process.env.NODE_ENV === 'production', // Use secure cookies in production
                secure: false, // Set to true if using HTTPS
                // sameSite: 'strict', // Prevent CSRF attacks
                // maxAge: 15 * 24 * 60 * 60 * 1000 // 15 days
            });
            res.send({ success: true });
        })

        // Firebase Authentication endpoints
        firebaseAuth(app, client.db('EduGateDB'));

        // Get courses added by a specific user
        app.get('/courses/my-courses', require('./middleware/flexible-auth').flexibleAuth, async (req, res) => {
            try {
                const userEmail = req.decoded?.email || req.user?.email;
                
                if (!userEmail) {
                    return res.status(400).send({ error: 'User email is required' });
                }

                const courses = await coursesCollection
                    .find({ addedByEmail: userEmail })
                    .sort({ addedAt: -1 })
                    .toArray();

                res.send(courses);
            } catch (error) {
                console.error('Error fetching user courses:', error);
                res.status(500).send({ error: 'Failed to fetch courses' });
            }
        });

        app.post('/courses', require('./middleware/flexible-auth').flexibleAuth, async (req, res) => {
            try {
                const course = req.body;
                const userEmail = req.decoded?.email || req.user?.email;
                
                // Add user information to the course
                course.addedByEmail = userEmail;
                course.addedByName = course.addedByName || userEmail;
                course.addedAt = new Date().toISOString();
                
                const result = await coursesCollection.insertOne(course);
                res.status(201).send(result);
            } catch (error) {
                console.error('Error creating course:', error);
                res.status(500).send({ error: 'Failed to create course' });
            }
        });

        app.get('/courses', async (req, res) => {
            try {
                // Parse query params for limit and sort
                const limit = parseInt(req.query.limit) || 20;
                let sort = {};
                
                // Handle different sort options
                if (req.query.sort === 'addedAt_desc') {
                    sort = { addedAt: -1 };
                } else if (req.query.sort === 'enrollments_desc') {
                    // Get enrollment counts for all courses
                    const enrollmentCounts = await enrolledUsersCollection.aggregate([
                        {
                            $group: {
                                _id: "$courseId",
                                enrollmentCount: { $sum: 1 }
                            }
                        }
                    ]).toArray();

                    // Create a map of courseId to enrollment count
                    const enrollmentMap = {};
                    enrollmentCounts.forEach(item => {
                        enrollmentMap[item._id] = item.enrollmentCount;
                    });

                    // Fetch all courses
                    const courses = await coursesCollection.find().toArray();

                    // Add enrollment count to each course
                    const coursesWithEnrollments = courses.map(course => ({
                        ...course,
                        enrollments: enrollmentMap[course._id.toString()] || 0
                    }));

                    // Sort by enrollment count and limit
                    const sortedCourses = coursesWithEnrollments
                        .sort((a, b) => b.enrollments - a.enrollments)
                        .slice(0, limit);

                    return res.send(sortedCourses);
                }

                // Default sorting (by addedAt)
                const courses = await coursesCollection
                    .find()
                    .sort(sort)
                    .limit(limit)
                    .toArray();

                res.send(courses);
            } catch (error) {
                console.error('Error fetching courses:', error);
                res.status(500).send({ error: 'Failed to fetch courses' });
            }
        });

        app.get('/courses/:id', async (req, res) => {
            const courseId = req.params.id;
            const course = await coursesCollection.findOne({ _id: new ObjectId(courseId) });
            if (!course) {
                return res.status(404).send({ error: 'Course not found' });
            }
            res.send(course);
        });

        app.put('/courses/:id', require('./middleware/flexible-auth').flexibleAuth, async (req, res) => {
            try {
                const courseId = req.params.id;
                const updatedCourse = req.body;
                const userEmail = req.decoded?.email || req.user?.email;
                
                // Validate required fields
                if (!updatedCourse.title || !updatedCourse.description || !updatedCourse.imageUrl || !updatedCourse.duration) {
                    return res.status(400).send({ error: 'All fields are required' });
                }

                // Check if course exists
                const existingCourse = await coursesCollection.findOne({ _id: new ObjectId(courseId) });
                if (!existingCourse) {
                    return res.status(404).send({ error: 'Course not found' });
                }

                // Check if user owns the course
                if (existingCourse.addedByEmail !== userEmail) {
                    return res.status(403).send({ error: 'Not authorized to update this course' });
                }

                // Update the course
                const result = await coursesCollection.updateOne(
                    { _id: new ObjectId(courseId) },
                    { 
                        $set: {
                            title: updatedCourse.title,
                            description: updatedCourse.description,
                            imageUrl: updatedCourse.imageUrl,
                            duration: updatedCourse.duration,
                            updatedByEmail: userEmail,
                            updatedByName: updatedCourse.updatedByName || userEmail,
                            updatedAt: new Date().toISOString()
                        }
                    }
                );

                if (result.modifiedCount === 0) {
                    return res.status(400).send({ error: 'No changes were made' });
                }

                res.send({ message: 'Course updated successfully', modifiedCount: result.modifiedCount });
            } catch (error) {
                console.error('Error updating course:', error);
                res.status(500).send({ error: 'Failed to update course' });
            }
        });

        // Delete a course
        app.delete('/courses/:id', require('./middleware/flexible-auth').flexibleAuth, async (req, res) => {
            try {
                const courseId = req.params.id;
                const userEmail = req.decoded?.email || req.user?.email;

                // Check if course exists
                const course = await coursesCollection.findOne({ _id: new ObjectId(courseId) });
                if (!course) {
                    return res.status(404).send({ error: 'Course not found' });
                }

                // Check if user owns the course
                if (course.addedByEmail !== userEmail) {
                    return res.status(403).send({ error: 'Not authorized to delete this course' });
                }

                // Delete the course
                const result = await coursesCollection.deleteOne({ _id: new ObjectId(courseId) });

                if (result.deletedCount === 0) {
                    return res.status(400).send({ error: 'Failed to delete course' });
                }

                // Also delete any enrollments for this course
                await Promise.all([
                    enrolledUsersCollection.deleteMany({ courseId }),
                    enrolledCoursesCollection.deleteMany({ courseId })
                ]);

                res.send({ message: 'Course deleted successfully' });
            } catch (error) {
                console.error('Error deleting course:', error);
                res.status(500).send({ error: 'Failed to delete course' });
            }
        });

        // Use the enrollments router
        app.use('/enrollments', enrollmentsRouter);

        // Use the jobs router
        app.use('/jobs', jobsRouter);

        // Get all courses enrolled by a user (updated to use flexibleAuth)
        app.get('/enrollments/user/:userEmail',verifyFirebaseToken, async (req, res) => {
            try {
                const { userEmail } = req.params;
                const authenticatedEmail = req.decoded?.email || req.user?.email;

                // Verify the user is accessing their own enrollments
                if (userEmail !== authenticatedEmail) {
                    return res.status(403).json({ error: 'Forbidden - You can only view your own enrollments' });
                }

                if (!userEmail) {
                    return res.status(400).json({ error: 'User email is required' });
                }

                const enrollments = await enrolledUsersCollection
                    .find({ userEmail })
                    .toArray();

                // Get course details for each enrollment
                const enrolledCourses = await Promise.all(
                    enrollments.map(async (enrollment) => {
                        const course = await coursesCollection.findOne({ 
                            _id: new ObjectId(enrollment.courseId) 
                        });
                        return {
                            ...enrollment,
                            courseDetails: course
                        };
                    })
                );

                res.json(enrolledCourses);
            } catch (error) {
                console.error('Error fetching enrolled courses:', error);
                res.status(500).json({ error: 'Failed to fetch enrolled courses' });
            }
        });

        // Get current user's enrolled courses (simpler endpoint)
        app.get('/enrollments/my-courses', flexibleAuth, async (req, res) => {
            try {
                const userEmail = req.decoded?.email || req.user?.email;

                if (!userEmail) {
                    return res.status(400).json({ error: 'User email is required' });
                }

                const enrollments = await enrolledUsersCollection
                    .find({ userEmail })
                    .toArray();

                // Get course details for each enrollment
                const enrolledCourses = await Promise.all(
                    enrollments.map(async (enrollment) => {
                        const course = await coursesCollection.findOne({ 
                            _id: new ObjectId(enrollment.courseId) 
                        });
                        return {
                            ...enrollment,
                            courseDetails: course
                        };
                    })
                );

                res.json(enrolledCourses);
            } catch (error) {
                console.error('Error fetching enrolled courses:', error);
                res.status(500).json({ error: 'Failed to fetch enrolled courses' });
            }
        });

        // Send a ping to confirm a successful connection
        // await client.db("admin").command({ ping: 1 });
        // console.log("Pinged your deployment. You successfully connected to MongoDB!");

        // Start the server
        app.listen(port, () => {
            console.log(`Server is running on port ${port}`);
        });
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
}

run().catch(console.dir);

app.get('/', (req, res) => {
    res.send('Hello World!')
}) 