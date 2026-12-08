// Prints a fresh VAPID key pair for push alerts: `npm run vapid`. Put both into the Worker's secrets.
import { generateVapidKeys } from '../server/webPush.ts';

const keys = await generateVapidKeys();
// eslint-disable-next-line no-console -- the keys are the output
console.log(`VAPID_PUBLIC_KEY=${keys.publicKey}\nVAPID_PRIVATE_KEY=${keys.privateKey}`);
