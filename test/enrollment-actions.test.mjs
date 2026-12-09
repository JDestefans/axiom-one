import assert from 'node:assert/strict';
import test from 'node:test';
import { enrollmentActions } from '../app/enrollment-actions.mjs';

test('manual account creation is limited to pending requests and administrators', () => {
  assert.deepEqual(enrollmentActions({ status: 'pending' }, 'admin'),
    ['send', 'create', 'edit', 'cancel']);
  assert.deepEqual(enrollmentActions({ status: 'pending' }, 'consultant'),
    ['send', 'edit', 'cancel']);
  assert.deepEqual(enrollmentActions({ status: 'pending', manual_test: true }, 'admin'),
    ['create', 'edit', 'cancel']);
});

test('review, delivery, revocation, and archive actions follow backend transitions', () => {
  assert.deepEqual(enrollmentActions({ status: 'delivery_review' }, 'admin'), ['edit', 'retry', 'cancel']);
  assert.deepEqual(enrollmentActions({ status: 'delivery_review', invited_user_id: 'user' }, 'admin'), ['cancel']);
  assert.deepEqual(enrollmentActions({ status: 'sending' }, 'admin'), []);
  assert.deepEqual(enrollmentActions({ status: 'sent' }, 'admin'), ['revoke']);
  assert.deepEqual(enrollmentActions({ status: 'revoked' }, 'admin'), ['archive']);
  assert.deepEqual(enrollmentActions({ status: 'accepted' }, 'admin'), ['archive']);
  assert.deepEqual(enrollmentActions({ status: 'accepted', archived_at: '2026-12-09' }, 'admin'), []);
});
