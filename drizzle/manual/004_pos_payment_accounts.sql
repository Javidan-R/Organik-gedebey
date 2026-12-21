BEGIN;

LOCK TABLE finance_accounts IN SHARE ROW EXCLUSIVE MODE;

INSERT INTO finance_accounts (name, type, currency)
SELECT 'Mağaza kassası', 'cash', 'AZN'
WHERE NOT EXISTS (SELECT 1 FROM finance_accounts WHERE type = 'cash');

INSERT INTO finance_accounts (name, type, currency)
SELECT 'Mağaza POS terminalı', 'pos', 'AZN'
WHERE NOT EXISTS (SELECT 1 FROM finance_accounts WHERE type = 'pos');

COMMIT;
