// Making a class in a journey: the two things the window asks for. `box` is the window, `ages` as its button says it.
export async function fillNewClass(box, name, ages = 'Adults') {
  await box.getByLabel('Class name', { exact: true }).fill(name);
  await box.getByRole('radiogroup', { name: /^How old are/ }).getByRole('radio', { name: ages, exact: true }).click();
}
