import admin from 'firebase-admin';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

// Load .env files using __dirname for consistent path resolution
const rootDir = path.resolve(__dirname, '../..'); // Go up from dist/config/ to backend/
const envPaths = [
  path.join(rootDir, '.env'),
  path.join(process.cwd(), '.env'),
];
for (const envPath of envPaths) {
  dotenv.config({ path: envPath, override: false });
}

// Initialize Firebase Admin SDK
let serviceAccount: admin.ServiceAccount | undefined;

// Get the backend directory (where dist/ and config/ folders are)
const backendDir = path.resolve(__dirname, '../..');

// Paths to check for service-account.json (using __dirname for reliable resolution)
const possibleFilePaths = [
    // 1. Environment Variable (highest priority)
    process.env.FIREBASE_SERVICE_ACCOUNT ? 'env' : null,
    // 2. Production structure - relative to backend root (works in any VM)
    path.join(backendDir, 'config/firebase-credentials/service-account.json'),
    // 3. Quick dev placement
    path.join(process.cwd(), 'service-account.json'),
    // 4. Running from dist/ (fallback)
    path.join(process.cwd(), '../config/firebase-credentials/service-account.json'),
].filter(Boolean) as string[];

let credentialsLoaded = false;

try {
    // 1. Try environment variable (JSON string)
    if (process.env.FIREBASE_SERVICE_ACCOUNT) {
        try {
            serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
            console.log("✅ [Firebase] Loaded credentials from environment variable");
            credentialsLoaded = true;
        } catch {
            console.error("❌ [Firebase] Failed to parse FIREBASE_SERVICE_ACCOUNT env var");
        }
    }

    // 2. Try local files if not found in env
    if (!credentialsLoaded) {
        console.log("🔍 [Firebase] Checking for service-account.json file...");
        for (const filePath of possibleFilePaths) {
            if (filePath === 'env') continue; // Skip env placeholder
            
            console.log(`   Checking: ${filePath}`);
            if (fs.existsSync(filePath)) {
                try {
                    const fileContent = fs.readFileSync(filePath, 'utf8');
                    serviceAccount = JSON.parse(fileContent);
                    console.log(`✅ [Firebase] Loaded credentials from: ${filePath}`);
                    credentialsLoaded = true;
                    break;
                } catch {
                    console.error(`❌ [Firebase] Failed to parse: ${filePath}`);
                }
            } else {
                console.log(`   ❌ File not found: ${filePath}`);
            }
        }
    }

    // Initialize Admin SDK
    if (credentialsLoaded && serviceAccount && !admin.apps.length) {
        admin.initializeApp({
            credential: admin.credential.cert(serviceAccount)
        });
        console.log("🚀 [Firebase] Admin SDK initialized successfully");
    } else if (!credentialsLoaded) {
        console.warn("⚠️  [Firebase] NOT INITIALIZED: Missing credentials.");
        console.warn("   Push notifications will not work.");
        console.warn("   To fix:");
        console.warn("   1. Place 'service-account.json' in 'backend/config/firebase-credentials/'");
        console.warn("   2. Or set FIREBASE_SERVICE_ACCOUNT environment variable");
    }

} catch (error) {
    console.error("❌ [Firebase] Initialization CRITICAL error:", error);
}

// --- Helper Functions ---

export const isFirebaseAdminReady = (): boolean => admin.apps.length > 0;

export const sendNotification = async (token: string, title: string, body: string, data?: any) => {
    if (!admin.apps.length) {
        throw new Error("Firebase Admin not initialized. Check server logs.");
    }

    try {
        const message = {
            notification: { title, body },
            data: data || {},
            token: token
        };

        const response = await admin.messaging().send(message);
        console.log(`✅ [Firebase] Sent to 1 device. ID: ${response}`);
        return response;
    } catch (error) {
        console.error('❌ [Firebase] Send Error:', error);
        throw error;
    }
};

const normalizeNotificationData = (data?: Record<string, unknown>): Record<string, string> => {
    if (!data || typeof data !== 'object') {
        return {};
    }

    return Object.entries(data).reduce<Record<string, string>>((accumulator, [key, value]) => {
        if (typeof value === 'undefined' || value === null) {
            return accumulator;
        }

        accumulator[key] = typeof value === 'string' ? value : JSON.stringify(value);
        return accumulator;
    }, {});
};

type MulticastSendResult = {
    successCount: number;
    failureCount: number;
    responses: Array<{ success: boolean; error?: { code?: string; message?: string } }>;
};

export const sendMulticastNotification = async (
    tokens: string[],
    title: string,
    body: string,
    data?: any,
    options?: { dataOnly?: boolean },
): Promise<MulticastSendResult> => {
    if (!admin.apps.length) {
         throw new Error("Firebase Admin not initialized. Check server logs.");
    }

    if (!tokens || tokens.length === 0) {
        console.warn("⚠️ [Firebase] No tokens provided for multicast.");
        return { successCount: 0, failureCount: 0, responses: [] };
    }

    try {
        // Data-only avoids Chrome/Android auto-displaying a notification AND
        // the service worker showing a second one (classic FCM double popup).
        const useDataOnly = options?.dataOnly === true || data?.type === 'adhan';
        const normalizedData = normalizeNotificationData({
            title,
            body,
            ...(data || {}),
        });

        const isAdhan = data?.type === 'adhan' || data?.playAdhan === '1';
        const clickLink = typeof data?.url === 'string' && data.url
            ? data.url
            : '/prayers';
        const ttlSeconds = isAdhan ? 120 : 86400;
        const apnsExpiration = String(Math.floor(Date.now() / 1000) + ttlSeconds);
        const webpush = {
            headers: {
                Urgency: 'high' as const,
                TTL: String(ttlSeconds),
            },
            fcmOptions: {
                link: clickLink,
            },
        };
        const androidConfig: admin.messaging.AndroidConfig = {
            priority: 'high',
            ...(isAdhan ? { ttl: ttlSeconds * 1000 } : {}),
        };
        const apnsConfig: admin.messaging.ApnsConfig = {
            headers: {
                'apns-priority': '10',
                'apns-expiration': apnsExpiration,
            },
        };

        const message: admin.messaging.MulticastMessage = useDataOnly
            ? {
                data: normalizedData,
                webpush,
                android: androidConfig,
                apns: apnsConfig,
                tokens,
            }
            : {
                notification: { title, body },
                data: normalizeNotificationData(data),
                webpush,
                android: androidConfig,
                apns: apnsConfig,
                tokens,
            };

        const response = await admin.messaging().sendEachForMulticast(message);
        console.log(`📢 [Firebase] Broadcast: ${response.successCount} sent, ${response.failureCount} failed.`);
        
        // Log detailed failure information for debugging
        if (response.failureCount > 0) {
            response.responses.forEach((resp, idx) => {
                if (!resp.success) {
                    const tokenPreview = tokens[idx]?.substring(0, 20) + '...';
                    console.warn(`   ❌ Token ${tokenPreview} failed: ${resp.error?.code} - ${resp.error?.message}`);
                }
            });
        }

        return response;
    } catch (error: any) {
        console.error('❌ [Firebase] Multicast Error:', error);
        throw error;
    }
};
