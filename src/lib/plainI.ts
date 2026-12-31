// A Turkish keyboard has two more letters that look like our i: ı without a dot and İ with one. In an English answer
// they are the i the learner meant. Every other letter still counts as it is written. Whatever compares typed answers
// calls this before it changes capitals: 'İ'.toLowerCase() is an i and a loose dot, which equals nothing.
export const plainI = (s: string) => s.replace(/ı/g, 'i').replace(/İ/g, 'I').replace(/([iI])\u0307/g, '$1');
