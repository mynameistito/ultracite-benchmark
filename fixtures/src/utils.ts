import { add } from "./messy"

export function multiply(a: number, b: number) {
  return add(a, b) * b
}

export function divide(a: number, b: number) {
  if (b == 0) {
    throw new Error("division by zero")
  }
  return a / b
}

export const PI = 3.14159

export function greet(name?: string) {
  return "Hello, " + (name || "world") + "!"
}
