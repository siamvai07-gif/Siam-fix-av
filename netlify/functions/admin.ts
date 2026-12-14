/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { executeAdminAction } from '../../shared/rbac';

function buildHeaders(event: any) {
  const origin = event.headers?.origin || event.headers?.Origin || '';
  const host = event.headers?.host || event.headers?.Host || '';
  const baseHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
  if (origin && host && (origin === `https://${host}` || origin === `http://${host}`)) {
    baseHeaders['Access-Control-Allow-Origin'] = origin;
  }
  return baseHeaders;
}

export const handler = async (event: any) => {
  const headers = buildHeaders(event);

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ ok: false, error: 'Method Not Allowed' }),
    };
  }

  try {
    let body: any = {};
    try {
      body = JSON.parse(event.body || '{}');
    } catch {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: 'Invalid JSON' }) };
    }

    const authHeader = event.headers?.authorization || event.headers?.Authorization;
    const result = await executeAdminAction(body, authHeader);

    return {
      statusCode: result.status,
      headers,
      body: JSON.stringify(result.body),
    };
  } catch (err: any) {
    console.error('Netlify function error:', err);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ ok: false, error: err.message || 'Internal server error' }),
    };
  }
};
