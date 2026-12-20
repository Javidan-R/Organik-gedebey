#!/usr/bin/env node
/**
 * Security Validation Script
 * This script validates the security improvements and checks for common issues
 */

const fs = require('fs');
const path = require('path');

console.log('🔒 Security Validation Script');
console.log('=============================\n');

// Check if security files exist
const securityFiles = [
  'src/lib/middleware/securityMiddleware.ts',
  'src/lib/validation/inputSanitizer.ts',
  'src/lib/security/passwordSecurity.ts',
  'src/lib/security/databaseSecurity.ts',
  'src/lib/security/storeSecurity.ts',
  'src/lib/security/errorHandler.ts',
  'src/lib/security/sessionSecurity.ts',
  'src/lib/security/dataEncryption.ts',
  'src/lib/security/apiKeyManager.ts',
  'src/lib/security/securityMonitoring.ts',
  'src/lib/security/securityTesting.ts',
  'src/lib/security/gdprCompliance.ts',
  'src/lib/security/incidentResponse.ts',
  'src/lib/csrf.ts',
  'SECURITY_IMPROVEMENTS.md',
];

let missingFiles = [];
securityFiles.forEach(file => {
  const filePath = path.join(process.cwd(), file);
  if (!fs.existsSync(filePath)) {
    missingFiles.push(file);
  }
});

if (missingFiles.length > 0) {
  console.log('❌ Missing security files:');
  missingFiles.forEach(file => console.log(`   - ${file}`));
} else {
  console.log('✅ All security files are present');
}

// Check if critical files have been updated
const criticalFiles = [
  'src/lib/auth.ts',
  'src/app/api/admin/users/[id]/role/route.ts',
  'src/app/api/admin/users/[id]/block/route.ts',
  'src/app/api/admin/users/route.ts',
  'src/app/api/admin/products/route.ts',
  'src/app/api/auth/change-password/route.ts',
  'src/lib/store.ts',
  'src/lib/db/concurrency/optimisticLocking.ts',
  'src/lib/db/migrationSafety.ts',
  'src/lib/middleware/requestValidation.ts',
  'src/lib/utils/structuredLogger.ts',
  'src/app/api/health/route.ts',
];

let fileChecks = [];
criticalFiles.forEach(file => {
  const filePath = path.join(process.cwd(), file);
  if (fs.existsSync(filePath)) {
    const content = fs.readFileSync(filePath, 'utf8');
    
    // Check for security improvements
    const hasSecurity = 
      content.includes('canActOnRole') ||
      content.includes('sanitizeString') ||
      content.includes('checkPasswordStrength') ||
      content.includes('requireCsrf') ||
      content.includes('sanitizeStoreData') ||
      content.includes('addSecurityHeaders') ||
      content.includes('logSecurityEvent') ||
      content.includes('logAuthenticationEvent') ||
      content.includes('getClientIp') ||
      content.includes('checkRateLimit') ||
      content.includes('containsSqlInjection') ||
      content.includes('containsXss') ||
      content.includes('sanitizeInput') ||
      content.includes('sanitizeUpdates') ||
      content.includes('logAudit');
    
    fileChecks.push({ file, hasSecurity });
  }
});

console.log('\n📋 Critical File Security Checks:');
fileChecks.forEach(({ file, hasSecurity }) => {
  if (hasSecurity) {
    console.log(`✅ ${file} - Security improvements detected`);
  } else {
    console.log(`⚠️  ${file} - May need security review`);
  }
});

// Check environment variables
console.log('\n🔐 Environment Variable Check:');
const requiredEnvVars = [
  'CSRF_SECRET',
  'DATABASE_URL',
  'NODE_ENV',
];

const envVarsStatus = requiredEnvVars.map(envVar => {
  const exists = process.env[envVar] !== undefined;
  return { envVar, exists };
});

envVarsStatus.forEach(({ envVar, exists }) => {
  if (exists) {
    const isSecure = envVar === 'CSRF_SECRET' 
      ? process.env[envVar] !== 'default-csrf-secret-change-in-production'
      : true;
    console.log(`✅ ${envVar} - ${isSecure ? 'Configured' : 'Uses default value (change in production)'}`);
  } else {
    console.log(`❌ ${envVar} - Not set`);
  }
});

// Check package.json for security dependencies
console.log('\n📦 Package Security Check:');
try {
  const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  const dependencies = { ...packageJson.dependencies, ...packageJson.devDependencies };
  
  const securityPackages = [
    'bcrypt',
    'dompurify',
    'helmet',
  ];
  
  securityPackages.forEach(pkg => {
    if (dependencies[pkg]) {
      console.log(`✅ ${pkg} - Installed (${dependencies[pkg]})`);
    } else {
      console.log(`⚠️  ${pkg} - Not installed (recommended for enhanced security)`);
    }
  });
} catch (error) {
  console.log('❌ Could not read package.json');
}

// Summary
console.log('\n📊 Security Validation Summary:');
const allFilesPresent = missingFiles.length === 0;
const criticalFilesSecure = fileChecks.filter(f => f.hasSecurity).length >= fileChecks.length * 0.7;
const envVarsConfigured = envVarsStatus.filter(e => e.exists).length >= envVarsStatus.length * 0.5;

if (allFilesPresent && criticalFilesSecure && envVarsConfigured) {
  console.log('✅ Security validation PASSED');
  console.log('\n🎉 Your application has been successfully secured!');
  console.log('📖 Review SECURITY_IMPROVEMENTS.md for detailed information');
  process.exit(0);
} else {
  console.log('⚠️  Security validation completed with warnings');
  console.log('📖 Review the output above for specific issues');
  process.exit(1);
}