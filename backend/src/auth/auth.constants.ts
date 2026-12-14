// Shared validation constants reused across registration and account settings.
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;
export const PASSWORD_NUMBER_REGEX = /\d/;
export const PASSWORD_NUMBER_MESSAGE =
  'password must contain at least one number';

export const USERNAME_REGEX = /^[A-Za-z0-9_]{3,20}$/;
export const USERNAME_MESSAGE =
  'username must be 3 to 20 characters: letters, digits and underscore';

export const PHONE_REGEX = /^\+?\d{8,15}$/;
export const PHONE_MESSAGE =
  'phone must be 8 to 15 digits with an optional leading +';
