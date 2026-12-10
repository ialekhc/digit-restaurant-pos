import { getUserModel } from './authContext.js';
import { asyncHandler } from '../../shared/index.js';
import { ApiError } from '../../shared/index.js';
import { generateToken } from '../../shared/index.js';
import { buildPublicUser } from '../../shared/index.js';

const sanitizeUser = (user) => buildPublicUser(user);

export const register = asyncHandler(async (req, res) => {
  const User = getUserModel();
  const { name, email, password, role, phone } = req.body;

  if (!name || !email || !password) {
    throw new ApiError(400, 'Name, email and password are required');
  }

  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(409, 'Email already in use');
  }

  const user = await User.create({ name, email, password, role, phone });

  res.status(201).json({
    message: 'User registered successfully',
    data: sanitizeUser(user)
  });
});

export const login = asyncHandler(async (req, res) => {
  const User = getUserModel();
  const { email, password } = req.body;
  if (!email || !password) {
    throw new ApiError(400, 'Email and password are required');
  }

  const user = await User.findOne({ email });
  if (!user) {
    throw new ApiError(401, 'Invalid credentials');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid credentials');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'User account is inactive');
  }

  const token = generateToken({ id: user._id, role: user.role });

  res.json({
    message: 'Login successful',
    token,
    user: sanitizeUser(user)
  });
});

export const getProfile = asyncHandler(async (req, res) => {
  res.json({ data: sanitizeUser(req.user) });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { oldPassword, newPassword } = req.body;

  if (!oldPassword || !newPassword) {
    throw new ApiError(400, 'Old password and new password are required');
  }

  const user = await User.findById(req.user._id);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const isMatch = await user.comparePassword(oldPassword);
  if (!isMatch) {
    throw new ApiError(400, 'Old password is incorrect');
  }

  user.password = newPassword;
  await user.save();

  res.json({ message: 'Password changed successfully' });
});
