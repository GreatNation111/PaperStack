import { sendPushToTokens } from '../lib/push.js';

export default async function handler(req: any, res: any) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed. Use POST.' });
    }

    try {
        const { tokens, title, body, data } = req.body;

        if (!tokens || !Array.isArray(tokens) || tokens.length === 0) {
            return res.status(400).json({ error: 'No valid device tokens provided.' });
        }

        const stringData: Record<string, string> = {};
        if (data && typeof data === 'object') {
            for (const [key, value] of Object.entries(data)) {
                if (value == null) continue;
                stringData[key] = String(value);
            }
        }

        const response = await sendPushToTokens(tokens, title, body, stringData);

        res.status(200).json({
            success: true,
            successCount: response.successCount,
            failureCount: response.failureCount,
        });
    } catch (error: any) {
        console.error('Error dispatching push notification:', error);
        res.status(500).json({ error: 'Internal server error while dispatching push.', details: error.message });
    }
}
