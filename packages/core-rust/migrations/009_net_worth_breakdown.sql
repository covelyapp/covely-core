-- Add breakdown_json to store account type composition [e.g. {"checking": 1000, "investment": 5000}]
ALTER TABLE net_worth_snapshots ADD COLUMN breakdown_json TEXT;
