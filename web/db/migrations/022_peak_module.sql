-- Saved bids from the Peak Solar Bid tab (SECI assured peak supply from solar, web/src/peak) use module 'peak'.
ALTER TABLE scenarios DROP CONSTRAINT IF EXISTS scenarios_module_check;
ALTER TABLE scenarios ADD CONSTRAINT scenarios_module_check CHECK (module IN ('rtc', 'fdre', 'bess', 'seci', 'cfd', 'cfdOwnSolar', 'fdrex', 'peak'));
