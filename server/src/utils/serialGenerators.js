const compactSerial = (prefix, value) => `${prefix}-${String(value).padStart(4, '0')}`;

export const generateScopedSerial = async ({ model, field, prefix }) => {
  let nextNumber = (await model.countDocuments({})) + 1001;

  while (await model.findOne({ [field]: compactSerial(prefix, nextNumber) })) {
    nextNumber += 1;
  }

  return compactSerial(prefix, nextNumber);
};
