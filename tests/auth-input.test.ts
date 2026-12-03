import assert from "node:assert/strict";
import test from "node:test";
import { digitsFromOtpInput, normalizedAuthCode, normalizedAuthEmail } from "../lib/auth-input.ts";

test("email OTP normalizes case and whitespace without accepting malformed addresses", () => {
  assert.equal(normalizedAuthEmail("  Student@Example.COM  "), "student@example.com");
  for (const value of ["", "missing-at", "abc@", "@example.com", "a b@example.com", "a@example.com\nBcc:spam", "x".repeat(255) + "@example.com", null, 42]) {
    assert.equal(normalizedAuthEmail(value), null, String(value));
  }
});

test("OTP accepts only six to eight ASCII digits on the server", () => {
  assert.equal(normalizedAuthCode(" 123456 "), "123456");
  assert.equal(normalizedAuthCode("12345678"), "12345678");
  for (const value of ["12345", "123456789", "123-456", "abcdef", "１２３４５６", null, 123456]) {
    assert.equal(normalizedAuthCode(value), null, String(value));
  }
});

test("UI paste normalizes one-time codes but never changes server validation", () => {
  assert.equal(digitsFromOtpInput("123 456"), "123456");
  assert.equal(digitsFromOtpInput("123-456"), "123456");
  assert.equal(digitsFromOtpInput("1D23 456789"), "12345678");
  assert.equal(digitsFromOtpInput("abcdef"), "");
});
