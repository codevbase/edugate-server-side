const admin = require('firebase-admin');
const path = require('path');
require('dotenv').config()

// Initialize Firebase Admin SDK using service account file
let firebaseApp;
try {
    console.log('🔧 Initializing Firebase Admin SDK...');
    let serviceAccount;
    // Try to load from base64 encoded environment variable first
    if (process.env.FIREBASE_ADMIN_KEY_BASE64) {
        console.log('📦 Using Firebase Admin key from base64 environment variable');
        const base64Key = process.env.FIREBASE_ADMIN_KEY_BASE64;
        try {
            const jsonString = Buffer.from(base64Key, 'base64').toString('utf-8');
            serviceAccount = JSON.parse(jsonString);
            console.log('✅ Decoded base64 key successfully');
        } catch (decodeError) {
            console.error('❌ Failed to decode or parse base64 Firebase Admin key:', decodeError);
            throw decodeError;
        }
    } else {
        // Fallback to local file
        console.log('📁 Using Firebase Admin key from local file');
        try {
            serviceAccount = require('./firebase-admin-key.json');
            console.log('✅ Loaded local firebase-admin-key.json successfully');
        } catch (fileError) {
            console.error('❌ Failed to load local firebase-admin-key.json:', fileError);
            throw fileError;
        }
    }
    if (serviceAccount) {
        console.log('✅ Service account loaded successfully');
        console.log('📧 Service account email:', serviceAccount.client_email);
        console.log('🏢 Project ID:', serviceAccount.project_id);
    }
    firebaseApp = admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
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

// Verify Firebase ID token directly (no storage needed)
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

// Middleware to verify Firebase token for protected routes
const verifyFirebaseAuth = async (req, res, next) => {
    console.log('🔒 Verifying Firebase authentication...');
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

// Firebase authentication endpoints
const firebaseAuth = (app, db) => {
    // Initialize Firebase Admin SDK
    try {
        const admin = require('firebase-admin');
        
        // Check if Firebase app is already initialized
        if (admin.apps.length === 0) {
            let serviceAccount;
            
            // Try to load from base64 encoded environment variable first
            if (process.env.FIREBASE_ADMIN_KEY_BASE64) {
                console.log('📦 Using Firebase Admin key from base64 environment variable');
                const base64Key = process.env.FIREBASE_ADMIN_KEY_BASE64;
                try {
                    const jsonString = Buffer.from(base64Key, 'base64').toString('utf-8');
                    serviceAccount = JSON.parse(jsonString);
                    console.log('✅ Decoded base64 key successfully');
                } catch (decodeError) {
                    console.error('❌ Failed to decode or parse base64 Firebase Admin key:', decodeError);
                    throw decodeError;
                }
            } else {
                // Fallback to local file
                console.log('📁 Using Firebase Admin key from local file');
                try {
                    serviceAccount = require('./firebase-admin-key.json');
                    console.log('✅ Loaded local firebase-admin-key.json successfully');
                } catch (fileError) {
                    console.error('❌ Failed to load local firebase-admin-key.json:', fileError);
                    throw fileError;
                }
            }
            if (serviceAccount) {
                console.log('✅ Service account loaded successfully');
                console.log('📧 Service account email:', serviceAccount.client_email);
                console.log('🏢 Project ID:', serviceAccount.project_id);
            }
            admin.initializeApp({
                credential: admin.credential.cert(serviceAccount)
            });
        }
    } catch (error) {
        console.error('Firebase Admin SDK initialization failed:', error);
    }

    // Firebase login/register endpoint
    app.post('/firebase-auth', verifyFirebaseToken, async (req, res) => {
        try {
            const { email, name, photoURL } = req.body;
            const userEmail = req.decoded.email;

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