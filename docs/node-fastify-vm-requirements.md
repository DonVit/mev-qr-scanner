# Node.js Fastify API --- VM Requirements

**Document status:** Initial sizing recommendation\
**Version:** 1.0\
**Date:** 2026-12-24

## 1. Purpose

Define the initial virtual machine (VM) requirements for hosting a
Node.js REST API built with Fastify and a PostgreSQL database.

The API and database will run on the same VM. The workload is expected
to be relatively light and primarily consists of standard CRUD
operations.

## 2. Workload assumptions

  Requirement        Target
  ------------------ ------------------------------------
  API framework      Fastify (Node.js)
  Expected traffic   Fewer than 10,000 requests per day
  Workload           Standard CRUD operations
  Database           PostgreSQL
  Deployment         API and database on the same VM
  Operating system   Ubuntu 24.04 LTS
  Containerization   Docker Compose

These assumptions are initial sizing inputs, not performance guarantees.
Actual capacity depends on request complexity, concurrent traffic,
database query efficiency, payload sizes, and background work.

## 3. Initial VM specification

  Resource             Initial requirement
  ------------------ ---------------------
  vCPU                                   2
  RAM                                 2 GB
  SSD storage                        40 GB
  Operating system        Ubuntu 24.04 LTS

**Recommendation:** Start with a 2 vCPU / 2 GB RAM VM and scale
vertically when monitoring indicates that additional resources are
needed.

## 4. Application architecture

``` text
Internet
   |
   v
Nginx (HTTPS termination / reverse proxy)
   |
   v
Fastify REST API (Node.js)
   |
   v
PostgreSQL
   |
   v
Persistent SSD volume
```

All components initially run on the same VM and are managed with Docker
Compose.

## 5. Initial resource budgets

The following figures are planning estimates, not enforced limits.

  Component                      Approximate RAM budget
  ---------------------------- ------------------------
  Ubuntu and system services                     350 MB
  Fastify / Node.js process                      300 MB
  PostgreSQL                                     700 MB
  Nginx                                           50 MB
  Remaining headroom                             648 MB
  **Total**                                    **2 GB**

Keep sufficient memory available for filesystem cache, temporary
workload spikes, and system processes. Adjust these budgets after
observing real usage.

## 6. Initial configuration

### Node.js / Fastify

-   Use a supported Node.js LTS release.
-   Set an initial V8 heap ceiling, for example:
    `--max-old-space-size=512`
-   Validate the memory limit under realistic load before enforcing it
    in production.
-   Keep business logic separate from HTTP route handlers where
    practical.

### PostgreSQL

-   Start with a connection pool of approximately 5--10 connections.
-   An initial `shared_buffers` value of `256MB` is reasonable for this
    VM size.
-   Review query plans and add indexes based on actual query patterns.
-   Monitor active connections, slow queries, memory use, and disk
    growth.

### Nginx

-   Use Nginx as the HTTPS reverse proxy in front of Fastify.
-   Configure TLS certificates and renewals.
-   Forward requests only to the API service.

### Docker Compose

-   Run the API, PostgreSQL, and Nginx as separate services.
-   Configure restart policies.
-   Store PostgreSQL data in a persistent Docker volume.
-   Keep secrets and environment-specific configuration out of the
    source repository.

## 7. Backup and operational requirements

-   Create automated daily PostgreSQL backups.
-   Store backups outside the VM, such as in object storage.
-   Define a retention policy for backups.
-   Test database restoration periodically.
-   Apply operating-system and dependency security updates.
-   Configure log rotation so logs cannot fill the disk.
-   Monitor disk capacity and database growth.

## 8. Monitoring and scaling criteria

Monitor at least:

-   CPU utilization and load.
-   RAM usage, swap activity, and out-of-memory events.
-   Disk usage and disk I/O.
-   API request rate, latency (including p95), and error rate.
-   PostgreSQL connections, slow queries, and query latency.
-   Backup completion and restore readiness.

Consider upgrading to **2 vCPU / 4 GB RAM** if memory pressure is
persistent, the VM swaps under normal load, or the application and
database need more headroom. Consider additional CPU or database
optimization if CPU saturation or query latency becomes persistent.

Do not scale based on daily request count alone. Peak requests per
second, concurrency, and query complexity are more useful capacity
indicators.

## 9. Out of scope for the initial deployment

The initial sizing does not assume:

-   High-availability or multi-region deployment.
-   A separate database server.
-   Heavy analytics or reporting queries.
-   CPU-intensive file or media processing.
-   Large background-job workloads.
-   Guaranteed traffic bursts without load testing.

These requirements should trigger a separate capacity review.

## 10. Summary

**Initial production starting point:**

-   2 vCPU
-   2 GB RAM
-   40 GB SSD
-   Ubuntu 24.04 LTS
-   Docker Compose
-   Nginx + Fastify + PostgreSQL on one VM
-   Daily off-VM database backups
-   Monitoring for application, database, and VM health

This is a cost-conscious starting configuration for the stated light
CRUD workload. Validate it with representative load tests and production
monitoring before treating it as a long-term capacity target.
