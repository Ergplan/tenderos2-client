-- Saved bids from the DMRC Bid tab (DMRC ORE/01: solar with a co-located battery, web/src/dmrc) use module 'dmrc'.
ALTER TABLE scenarios DROP CONSTRAINT IF EXISTS scenarios_module_check;
ALTER TABLE scenarios ADD CONSTRAINT scenarios_module_check CHECK (module IN ('rtc', 'fdre', 'bess', 'seci', 'cfd', 'cfdOwnSolar', 'fdrex', 'peak', 'dmrc'));
