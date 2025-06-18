const jwt = require('jsonwebtoken');
const admin = require('firebase-admin');

// Flexible authentication middleware that works with both Firebase and JWT
const flexibleAuth = async (req, res, next) => {

    try {
        const authHeader = req.headers.authorization;
        // console.log('Authorization Header:', authHeader);
        

        
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'No token provided' });
        }

        const token = authHeader.split('Bearer ')[1];
        
        // Try Firebase token first
        try {
            const decodedToken = await admin.auth().verifyIdToken(token);
            
            req.user = {
                email: decodedToken.email,
                uid: decodedToken.uid,
                name: decodedToken.name || decodedToken.email
            };
            
            return next();
        } catch (firebaseError) {
            // If Firebase verification fails, try JWT
            try {
                const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
                
                req.decoded = decoded;
                return next();
            } catch (jwtError) {
                return res.status(401).json({ error: 'Invalid token' });
            }
        }
    } catch (error) {
        return res.status(401).json({ error: 'Authentication failed' });
    }
};

module.exports = { flexibleAuth }; 