import {verifyBetaConfiguration} from './shared/beta-configuration.mjs';

verifyBetaConfiguration(process.env);

const securityHeaders = [
  { key:'X-Content-Type-Options', value:'nosniff' },
  { key:'Referrer-Policy', value:'strict-origin-when-cross-origin' },
  { key:'X-Frame-Options', value:'DENY' },
  { key:'Permissions-Policy', value:'camera=(), microphone=(), geolocation=(), payment=()' },
  { key:'Content-Security-Policy', value:"frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
];

export default {
  poweredByHeader:false,
  async headers() {
    return [{source:'/:path*',headers:securityHeaders}];
  },
};
