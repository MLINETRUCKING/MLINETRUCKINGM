# Rebuild plan

| Phase | What gets built |
| --- | --- |
| 0. Foundation | New codebase, design system, sign-in with 4 roles, sidebar layout, error monitoring |
| 1. Drivers & fleet | Driver profiles (type, pay agreement, pay period, contact, CDL), trucks, trailers |
| 2. Compliance & reminders | Expiring items for drivers, trucks, trailers and company filings; uploads (R2); dashboard alerts; not-cleared-to-drive list |
| 3. Loads ✅ | Customer/broker, lanes, loaded and empty miles, detention and extras, rate-con upload, broker records |
| 4. Settlements ✅ | Pay calculation per driver, itemized deductions, escrow, approval and locking, PDF statements |
| 5. Money ✅ | Expenses and fuel, invoices and overdue tracking, cost per mile, P&L, IFTA miles |
| 6. Dashboard & go-live | Full dashboard, reports, switch the domain over |

## Decisions
- Company drivers: 25% of total load pay; company pays their expenses.
- Owner-operators: per-driver agreement (% of load pay, per mile, or flat per load), deductions and escrow per driver.
- Pay period per driver (weekly or biweekly). Payment trigger per driver: after customer pays, or within X days of paperwork (49 CFR 376.12(f) for leased owner-operators).
- Roles: owner, office/dispatch, accountant (read-only), drivers (own records).
- Reminders: dashboard alerts (overdue, 7 days, 30 days). Old data: clean start.
