# Orbit on Oracle Cloud Always Free

Prepared for a future private equity recorder. No resources are provisioned by this file.
The current Windows dashboard, MCP bridge, option archive, Telegram pairing and broker credentials stay on the PC. The cloud recorder has no public listener or PC sync.

## Capacity and cost gate

At deployment, recheck [Oracle limits](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) and remaining tenancy allowance. Use one Always Free eligible Linux ARM64 VM.Standard.A1.Flex in the home region, up to 2 OCPUs and 12 GB RAM. Plan 50 GB boot and 100 GB persistent data within 200 GB combined. Stop if the cost estimate exceeds zero or no free capacity is available. Never substitute a paid shape. Idle instances can be reclaimed.

## Deployment checklist for later

1. Install Docker Engine and Compose v2 on the ARM64 VM. Restrict administrative access. Keep port 8765 private. Confirm the host clock is synchronized.
2. Mount the data volume at /srv/orbit before Docker starts. Create /srv/orbit/data on that volume with owner 10001:10001 and mode 0700. Verify the expected mount with findmnt. Keep /etc/orbit/recorder.env outside Git, root-owned mode 0600. Supply ANGEL_API_KEY, ANGEL_CLIENT_ID, ANGEL_PIN and ANGEL_TOTP_SECRET only after approving cloud broker access. These together can authorize account login. Confirm broker region and connection limits. Avoid competing local sessions.
3. From the checkout, run the following only after the cost and credential checks.

    sudo docker compose -f compose.oci.json config --quiet
    sudo docker compose -f compose.oci.json up -d --build
    sudo docker compose -f compose.oci.json ps

4. Verify market-hour timestamps in /srv/orbit/data/orbit_minutes.sqlite, test a restart and check data survives. Confirm missed intervals are visible. Use SQLite online backups and test a restore before relying on storage. Monitor free space and actual usage daily. Limit growth before disk exhaustion.
5. To pause without deleting data, use sudo docker compose -f compose.oci.json stop.

## Full platform acceptance gates

Before migrating the dashboard, replace Windows-only dependencies, implement authenticated private access and database sync, benchmark concurrent scans and backtests, validate the broker feed over multiple trading days and test recovery after host interruption. The recorder is limited to 3,000 mapped equity names. It does not record all NSE options.
