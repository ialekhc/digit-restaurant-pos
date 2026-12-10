let UserModel = null;
let lookupVendorIdByLoginUser = async () => null;

export const registerUserModel = (model) => {
  UserModel = model;
};

export const getUserModel = () => {
  if (!UserModel) {
    throw new Error('Auth module User model has not been registered');
  }
  return UserModel;
};

export const registerVendorLookup = (fn) => {
  lookupVendorIdByLoginUser = fn;
};

export const getVendorLookup = () => lookupVendorIdByLoginUser;
