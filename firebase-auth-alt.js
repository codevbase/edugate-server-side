const admin = require('firebase-admin');

// Alternative Firebase Admin SDK initialization
let firebaseApp;

try {
    console.log('🔧 Initializing Firebase Admin SDK (Alternative method)...');
    
    // Method 1: Try to use Application Default Credentials (recommended for production)
    if (process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.FIREBASE_PROJECT_ID) {
        console.log('📦 Using Application Default Credentials');
        firebaseApp = admin.initializeApp({
            projectId: process.env.FIREBASE_PROJECT_ID
        });
    }
    // Method 2: Try base64 encoded key
    else if (process.env.FIREBASE_ADMIN_KEY_BASE64) {
        console.log('📦 Using Firebase Admin key from base64 environment variable');
        const base64Key = process.env.FIREBASE_ADMIN_KEY_BASE64;
        const jsonString = Buffer.from(base64Key, 'base64').toString('utf-8');
        const serviceAccount = JSON.parse(jsonString);
        
        firebaseApp = admin.initializeApp({
            credential: admin.credential.cert(serviceAccount)
        });
    }
    // Method 3: Try JSON string environment variable
    else if (process.env.FIREBASE_ADMIN_KEY) {
        console.log('📦 Using Firebase Admin key from JSON string environment variable');
        const serviceAccount = JSON.parse(process.env.FIREBASE_ADMIN_KEY);
        
        firebaseApp = admin.initializeApp({
            credential: admin.credential.cert(serviceAccount)
        });
    }
    // Method 4: Fallback to local file
    else {
        console.log('📁 Using Firebase Admin key from local file');
        const serviceAccount = require('./firebase-admin-key.json');
        
        firebaseApp = admin.initializeApp({
            credential: admin.credential.cert(serviceAccount)
        });
    }
    
    console.log('✅ Firebase Admin SDK initialized successfully');
} catch (error) {
    console.error('❌ Firebase Admin SDK initialization error:', error);
    // App might already be initialized
    try {
        firebaseApp = admin.app();
        console.log('✅ Using existing Firebase app');
    } catch (appError) {
        console.error('❌ Failed to get existing Firebase app:', appError);
    }
}

// Export the same functions as the original file
const verifyFirebaseToken = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'No Firebase token provided' });
        }

        const firebaseToken = authHeader.split('Bearer ')[1];
        
        // Verify Firebase token directly
        const decodedToken = await admin.auth().verifyIdToken(firebaseToken);
        
        // Attach Firebase user info to request
        req.firebaseUser = decodedToken;
        next();
    } catch (error) {
        console.error('Firebase token verification failed:', error);
        res.status(401).json({ error: 'Invalid Firebase token' });
    }
};

const verifyFirebaseAuth = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'No authorization token provided' });
        }

        const token = authHeader.split('Bearer ')[1];
        
        // Verify Firebase token
        const decodedToken = await admin.auth().verifyIdToken(token);
        
        req.decoded = {
            email: decodedToken.email,
            uid: decodedToken.uid,
            firebase: true
        };
        
        console.log('Firebase user authenticated:', req.decoded);
        next();
    } catch (error) {
        console.error('Firebase authentication failed:', error);
        res.status(403).json({ error: 'Invalid token' });
    }
};

const firebaseAuth = (app, db) => {
    // Firebase login/register endpoint
    app.post('/firebase-auth', verifyFirebaseToken, async (req, res) => {
        try {
            const { email, name, photoURL } = req.body;
            const userEmail = req.firebaseUser.email;

            // Check if user exists in database
            const existingUser = await db.collection('edugate-users').findOne({ email: userEmail });

            if (existingUser) {
                // User exists, return success
                res.json({ 
                    success: true, 
                    message: 'Login successful',
                    user: existingUser
                });
            } else {
                // Create new user
                const newUser = {
                    email: userEmail,
                    name: name || email,
                    photoURL: photoURL || '',
                    createdAt: new Date().toISOString(),
                    role: 'student'
                };

                await db.collection('edugate-users').insertOne(newUser);

                res.status(201).json({ 
                    success: true, 
                    message: 'Registration successful',
                    user: newUser
                });
            }
        } catch (error) {
            console.error('Firebase auth error:', error);
            res.status(500).json({ error: 'Authentication failed' });
        }
    });

    // Get current user using Firebase token
    app.get('/me', verifyFirebaseAuth, async (req, res) => {
        try {
            const usersCollection = db.collection('edugate-users');
            const user = await usersCollection.findOne({ email: req.decoded.email });
            
            if (!user) {
                return res.status(404).json({ error: 'User not found' });
            }

            res.json({ user });
        } catch (error) {
            console.error('Error fetching user:', error);
            res.status(500).json({ error: 'Failed to fetch user' });
        }
    });
};

module.exports = { firebaseAuth, verifyFirebaseAuth, verifyFirebaseToken }; 