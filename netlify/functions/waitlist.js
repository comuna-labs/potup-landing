import { handleWaitlist } from '../../waitlist.js';

export default function waitlist(request, context) {
  return handleWaitlist(request, { clientAddress: context.ip });
}

export const config = {
  path: '/api/waitlist',
  // Enforced by Netlify across instances, using its trusted client identity.
  rateLimit: {
    windowLimit: 10,
    windowSize: 180,
    aggregateBy: ['ip', 'domain'],
    action: 'rate_limit',
  },
};
