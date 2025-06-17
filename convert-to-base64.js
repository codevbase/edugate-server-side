const fs = require('fs');
const path = require('path');

// Read the Firebase Admin key file
const firebaseKeyPath = path.join(__dirname, 'firebase-admin-key.json');

try {
    const firebaseKeyContent = fs.readFileSync(firebaseKeyPath, 'utf8');
    
    // Convert to base64
    const base64Key = Buffer.from(firebaseKeyContent).toString('base64');
    
    console.log('🔥 Firebase Admin Key converted to Base64:');
    console.log('='.repeat(50));
    console.log(base64Key);
    console.log('='.repeat(50));
    console.log('\n📋 Copy the above base64 string and set it as FIREBASE_ADMIN_KEY_BASE64 in your Vercel environment variables.');
    
} catch (error) {
    console.error('❌ Error reading Firebase Admin key file:', error.message);
    console.log('Make sure firebase-admin-key.json exists in the current directory.');
} 