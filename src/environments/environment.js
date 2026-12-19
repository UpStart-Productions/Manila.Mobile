"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.environment = void 0;
// Pointed at the production Manila API so the browser, simulator, live
// reload and device builds all hit real data with no local setup.
//
// To use a local Manila.Platform API instead (`npm run dev` there, API on
// :3101), swap apiBaseUrl to 'http://localhost:3101/api' (browser/simulator)
// or 'http://<mac-lan-ip>:3101/api' (device). Local dev skips Cognito, so the
// production pool below will not issue tokens that a local API accepts unless
// its .env points at the same pool.
exports.environment = {
    production: false,
    apiBaseUrl: 'https://api.yourmanila.app/api',
    cognito: {
        userPoolId: 'us-west-2_eCcfQI5g4',
        userPoolClientId: '32htqerl3oooe8bt2u4jomegbg',
        region: 'us-west-2',
        domain: 'auth.yourmanila.app',
    },
};
