process.env.NODE_ENV ??= 'test';
process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.JWT_SECRET ??= 'test-jwt-secret-for-jest';
process.env.OTP_PEPPER ??= 'test-otp-pepper-for-jest';
process.env.PANDASCORE_API_TOKEN ??= 'test-pandascore-token';
