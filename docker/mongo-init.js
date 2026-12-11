// Initialize MongoDB single-node replica set for local ACID transaction support
try {
  const status = rs.status();
  if (status.ok === 1) {
    print("Replica set rs0 already initialized.");
  }
} catch (err) {
  print("Initializing replica set rs0...");
  rs.initiate({
    _id: "rs0",
    members: [{ _id: 0, host: "mongo:27017" }]
  });
}
