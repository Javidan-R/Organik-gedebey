// src/lib/security/passwordSecurity.ts
// Password security utilities for secure password handling

import bcrypt from 'bcryptjs'
import { generatePassword } from '@/lib/auth/password-generator'
import { ADMIN_SPECIAL_CHARACTER } from '@/lib/auth/schemas'

/**
 * Password strength requirements
 */
export const PASSWORD_REQUIREMENTS = {
  minLength: 8,
  maxLength: 128,
  requireUppercase: true,
  requireLowercase: true,
  requireNumbers: true,
  requireSpecialChars: true,
  preventCommonPasswords: true,
  preventUserInfo: true,
}

/**
 * Common weak passwords to prevent
 */
const COMMON_PASSWORDS = [
  'password', '123456', '12345678', 'qwerty', 'abc123',
  'password1', 'password123', 'admin', 'root', 'welcome',
  'monkey', 'dragon', 'master', 'letmein', 'login',
  '1234567890', '1234567', '111111', '000000', 'sunshine',
  'iloveyou', 'princess', 'admin123', 'welcome123', 'password1234'
]

/**
 * Check password strength
 */
export function checkPasswordStrength(password: string, userInfo?: {
  email?: string
  firstName?: string
  lastName?: string
}): {
  valid: boolean
  strength: 'weak' | 'medium' | 'strong'
  errors: string[]
} {
  const errors: string[] = []
  let strengthScore = 0

  // Length check
  if (password.length < PASSWORD_REQUIREMENTS.minLength) {
    errors.push(`Şifrə ən az ${PASSWORD_REQUIREMENTS.minLength} simvol olmalıdır`)
  } else if (password.length >= 12) {
    strengthScore += 2
  } else {
    strengthScore += 1
  }

  if (password.length > PASSWORD_REQUIREMENTS.maxLength) {
    errors.push(`Şifrə ${PASSWORD_REQUIREMENTS.maxLength} simvoldan çox ola bilməz`)
  }

  // Uppercase check
  if (PASSWORD_REQUIREMENTS.requireUppercase && !/[A-Z]/.test(password)) {
    errors.push('Şifrə ən az bir böyük hərf ehtiva etməlidir')
  } else if (/[A-Z]/.test(password)) {
    strengthScore += 1
  }

  // Lowercase check
  if (PASSWORD_REQUIREMENTS.requireLowercase && !/[a-z]/.test(password)) {
    errors.push('Şifrə ən az bir kiçik hərf ehtiva etməlidir')
  } else if (/[a-z]/.test(password)) {
    strengthScore += 1
  }

  // Numbers check
  if (PASSWORD_REQUIREMENTS.requireNumbers && !/\d/.test(password)) {
    errors.push('Şifrə ən az bir rəqəm ehtiva etməlidir')
  } else if (/\d/.test(password)) {
    strengthScore += 1
  }

  // Special characters check
  if (PASSWORD_REQUIREMENTS.requireSpecialChars && !ADMIN_SPECIAL_CHARACTER.test(password)) {
    errors.push('Şifrə ən az bir xüsusi simvol ehtiva etməlidir')
  } else if (ADMIN_SPECIAL_CHARACTER.test(password)) {
    strengthScore += 1
  }

  // Common password check
  if (PASSWORD_REQUIREMENTS.preventCommonPasswords) {
    const lowerPassword = password.toLowerCase()
    if (COMMON_PASSWORDS.some(common => lowerPassword.includes(common))) {
      errors.push('Bu şifrə çox yayğın və zəifdir')
      strengthScore -= 2
    }
  }

  // User info check
  if (PASSWORD_REQUIREMENTS.preventUserInfo && userInfo) {
    const { email, firstName, lastName } = userInfo
    const lowerPassword = password.toLowerCase()
    
    if (email && lowerPassword.includes(email.split('@')[0].toLowerCase())) {
      errors.push('Şifrə email-inizdən hissələr ehtiva edə bilməz')
      strengthScore -= 2
    }
    
    if (firstName && lowerPassword.includes(firstName.toLowerCase())) {
      errors.push('Şifrə adınızdan hissələr ehtiva edə bilməz')
      strengthScore -= 2
    }
    
    if (lastName && lowerPassword.includes(lastName.toLowerCase())) {
      errors.push('Şifrə soyadınızdan hissələr ehtiva edə bilməz')
      strengthScore -= 2
    }
  }

  // Calculate strength
  let strength: 'weak' | 'medium' | 'strong'
  if (strengthScore >= 5) {
    strength = 'strong'
  } else if (strengthScore >= 3) {
    strength = 'medium'
  } else {
    strength = 'weak'
  }

  return {
    valid: errors.length === 0,
    strength,
    errors,
  }
}

/**
 * Hash password with bcrypt
 */
export async function hashPassword(password: string): Promise<string> {
  const saltRounds = 12 // Increased from 10 for better security
  return await bcrypt.hash(password, saltRounds)
}

/**
 * Verify password against hash
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return await bcrypt.compare(password, hash)
}

/**
 * Generate a secure random password
 */
export function generateSecurePassword(length: number = 20): string {
  return generatePassword(length);
}

/**
 * Check if password needs to be changed (e.g., expired or compromised)
 */
export function shouldChangePassword(lastChanged: Date, maxAgeDays: number = 90): boolean {
  const now = new Date()
  const daysSinceChange = (now.getTime() - lastChanged.getTime()) / (1000 * 60 * 60 * 24)
  return daysSinceChange > maxAgeDays
}

/**
 * Validate password against common patterns
 */
export function isPasswordCommon(password: string): boolean {
  const lowerPassword = password.toLowerCase()
  return COMMON_PASSWORDS.some(common => 
    lowerPassword === common || lowerPassword.includes(common)
  )
}

/**
 * Get password policy description
 */
export function getPasswordPolicyDescription(): string {
  return `Şifrə tələbləri:
- Ən az ${PASSWORD_REQUIREMENTS.minLength} simvol
- Ən az bir böyük hərf
- Ən az bir kiçik hərf  
- Ən az bir rəqəm
- Ən az bir xüsusi simvol (!@#$%^&*())
- Yayğın şifrələrdən fərqli olmalıdır`
}