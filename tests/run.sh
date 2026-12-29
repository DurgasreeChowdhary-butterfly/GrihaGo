#!/usr/bin/env bash
# Runs the end-to-end suite against a THROWAWAY database. It drops and recreates the public schema.
# Usage: TEST_DATABASE_URL=postgres://... tests/run.sh   (needs: npm run build, psql, python playwright)
# SUITE=mobile runs the phone booking journey, SUITE=layout the page-width sweep. The default is the full e2e suite.
set -e
cd "$(dirname "$0")/.."
: "${TEST_DATABASE_URL:?set TEST_DATABASE_URL to a disposable database}"
export DATABASE_URL="$TEST_DATABASE_URL" SESSION_SECRET=test-only-session-secret-0123456789abcdef APP_URL=http://localhost:3000
export ADMIN_EMAIL=owner@test.local ADMIN_PASSWORD=test-password-123 OTP_PROVIDER=console
export RAZORPAY_KEY_ID=rzp_test_local RAZORPAY_KEY_SECRET=test-key-secret RAZORPAY_WEBHOOK_SECRET=test-webhook-secret RAZORPAY_API_BASE=http://127.0.0.1:4600
psql "$DATABASE_URL" -qc "drop schema public cascade; create schema public;"
rm -rf uploads && npm run -s db:migrate && npm run -s db:seed
python3 tests/razorpay_stub.py & STUB=$!
npx next start -p 3000 > tests/server.log 2>&1 & APP=$!
trap 'kill $STUB $APP 2>/dev/null; pkill -f next-server 2>/dev/null || true' EXIT
for i in $(seq 40); do curl -sf -o /dev/null http://localhost:3000/ && break; sleep 0.5; done
python3 "tests/${SUITE:-e2e}.py"
