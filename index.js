const express = require('express')
const cors = require('cors')
const dotenv = require('dotenv')
const { MongoClient, ServerApiVersion } = require('mongodb')


const app = express()
const port = process.env.PORT || 3000
dotenv.config()


// Middleware
app.use(express.json())
app.use(cors())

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
        // Connect the client to the server	(optional starting in v4.7)
        // await client.connect();

        const usersCollection = client.db('EduGateDB').collection('edugate-users');
        const coursesCollection = client.db('EduGateDB').collection('edugate-courses');
        const enrolledUsersCollection = client.db('EduGateDB').collection('edugate-enrolled-users');
        const enrolledCoursesCollection = client.db('EduGateDB').collection('edugate-enrolled-courses');




        app.post('/courses', async (req, res) => {
            const course = req.body;
            const result = await coursesCollection.insertOne(course);
            console.log("Course created:", result);
            res.send(result);
        });

        app.get('/courses', async (req, res) => {
            // Parse query params for limit and sort
            const limit = parseInt(req.query.limit) || 6;
            const sort = req.query.sort === 'addedAt_desc' ? { addedAt: -1 } : {};

            // Fetch sorted and limited courses
            const courses = await coursesCollection
                .find()
                .sort(sort)
                .limit(limit)
                .toArray();

            res.send(courses);
        });



        // Send a ping to confirm a successful connection
        await client.db("admin").command({ ping: 1 });
        console.log("Pinged your deployment. You successfully connected to MongoDB!");
    } finally {
        // Ensures that the client will close when you finish/error
        // await client.close();
    }
}
run().catch(console.dir);

app.get('/', (req, res) => {
    res.send('Hello World!')
})

app.listen(port, () => {
    console.log(`Example app listening on port ${port}`)
})
