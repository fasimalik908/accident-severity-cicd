# Deploying on AWS EC2 (Module 4)

The platform runs on one Ubuntu EC2 instance with Docker Engine and the Docker Compose
plugin. Only the frontend container (nginx) is public, on port 80. The PHP API is
published on `127.0.0.1:8000` only, and the ML service has no published port at all.

```
Internet --80--> [EC2 security group: 22, 80] --> research-frontend (nginx :80)
                                                    └─ /api/ -> research-backend-php (:80) -> research-ml-service (:5000)
```

Files in this folder:

| File | Purpose |
|---|---|
| `bootstrap.sh` | Run once on a fresh instance: Docker + Compose plugin, docker group, 2 GB swap, `git clone`, `.env` |
| `deploy.sh` | Update: `git pull`, `docker compose pull`, `docker compose up -d --no-build --wait`, prune. Used by CI and by hand |

## 1. Launch the instance (AWS console)

1. Sign in to the AWS console and pick a **region** close to you (top right), e.g.
   `eu-central-1` (Frankfurt) or `us-east-1` (N. Virginia). Keep using the same region.
2. **EC2 → Instances → Launch instances**.
   - Name: `accident-severity-capstone`
   - AMI: **Ubuntu Server 24.04 LTS** (or 26.04 LTS), architecture **64-bit (x86)**.
     The CI publishes `linux/amd64` images, so do not choose an Arm (Graviton) instance.
   - Instance type: **t3.micro** (free tier eligible, 1 GB RAM; the bootstrap adds 2 GB swap)
     or **t3.small** (2 GB RAM, smoother, small hourly cost).
   - Key pair: **Create new key pair** → name `capstone-key`, type RSA, format `.pem`.
     The browser downloads `capstone-key.pem`. Keep it safe, then on your laptop:
     ```bash
     mv ~/Downloads/capstone-key.pem ~/.ssh/
     chmod 400 ~/.ssh/capstone-key.pem
     ```
   - Network settings → **Edit** → create a security group `capstone-web-sg` with exactly
     these inbound rules (see section 2):

     | Type | Port | Source | Why |
     |---|---|---|---|
     | SSH | 22 | My IP (or 0.0.0.0/0, see trade-off) | administration / CI deploy |
     | HTTP | 80 | 0.0.0.0/0 (Anywhere-IPv4) | the website |

     Do **not** add 8000, 8080, 5000 or anything else. HTTPS 443 is optional and only useful
     with a domain + TLS certificate.
   - Storage: 20 GiB gp3 (the three images need ~3 GB, plus build cache/logs).
3. **Launch instance**, open it and copy the **Public IPv4 address**.
4. Optional: **Elastic IPs → Allocate → Associate** with the instance, so the IP does not
   change when you stop/start it (an Elastic IP attached to a *running* instance is free;
   an unattached one is billed). Without it, update the `EC2_HOST` secret after every
   stop/start.

## 2. Security group trade-off for SSH (port 22)

- **Best practice:** SSH only from *My IP*. Then GitHub Actions cannot reach the server
  (runners use many changing IP ranges), so deploy **by hand** with `deploy.sh` (section 4)
  after the pipeline has published the images. The CI `deploy` job is skipped
  automatically while the secrets are not set.
- **Automatic CD from GitHub Actions:** SSH must be reachable from the runners, i.e.
  source `0.0.0.0/0` on port 22. This is acceptable for a short-lived capstone server
  because Ubuntu AMIs allow **key-only authentication** (password login is disabled:
  `PasswordAuthentication no`), and the private key exists only on your laptop and in the
  encrypted GitHub secret. Check it on the server:
  ```bash
  sudo sshd -T | grep -E 'passwordauthentication|permitrootlogin'
  # passwordauthentication no / permitrootlogin without-password (or no)
  ```
  After grading, change the rule back to *My IP* or stop the instance.

## 3. First-time setup on the server

```bash
ssh -i ~/.ssh/capstone-key.pem ubuntu@<PUBLIC_IP>

# on the server:
curl -fsSL https://raw.githubusercontent.com/fasimalik908/accident-severity-cicd/main/infra/ec2/bootstrap.sh -o bootstrap.sh
bash bootstrap.sh
newgrp docker            # or log out and in again, so "docker" works without sudo
cd ~/accident-severity-cicd
./infra/ec2/deploy.sh    # pulls the v1.0.0 images from GHCR and starts the stack
```

Then open `http://<PUBLIC_IP>/` in a browser.

`bootstrap.sh` writes `.env` with `FRONTEND_PORT=80` and
`ALLOWED_ORIGINS=http://<PUBLIC_IP>` (from the instance metadata service, IMDSv2).

If the GHCR packages are **private**, log in once before `deploy.sh`
(`docker login ghcr.io -u <github-user>` with a classic PAT that has `read:packages`), or
make the three packages public in GitHub → Your profile → Packages → Package settings.
No registry access at all? Build on the server instead (slow on t3.micro):
`BUILD_LOCALLY=1 ./infra/ec2/deploy.sh`.

## 4. Deploying updates

- **Automatic (CI/CD):** every push to `main` runs `Integration & E2E (full stack)`.
  Only if all E2E assertions pass, the `publish` job pushes the images and the `deploy` job
  SSHes into the instance, runs `deploy.sh`, then smoke-tests and runs
  `tests/e2e/e2e.sh` against `http://<EC2_HOST>`.
- **Manual:** `ssh -i ~/.ssh/capstone-key.pem ubuntu@<PUBLIC_IP> '~/accident-severity-cicd/infra/ec2/deploy.sh'`

### GitHub secrets for the deploy job

Run from the repository folder on your laptop (`gh` must be logged in):

```bash
gh secret set EC2_HOST --body "<PUBLIC_IP>"          # or the Elastic IP
gh secret set EC2_USER --body "ubuntu"
gh secret set EC2_SSH_KEY < ~/.ssh/capstone-key.pem  # the whole private key file
gh secret list
```

The job uses the GitHub environment `production` (created automatically on the first
run; you can add required reviewers to it under Settings → Environments). If `EC2_HOST`
or `EC2_SSH_KEY` is empty, the job finishes with a notice "Deployment skipped".

## 5. Evidence to screenshot for the report

1. EC2 → Instances → your instance: **Details** tab (instance type, AMI Ubuntu, state
   Running, Public IPv4 address).
2. EC2 → Security groups → `capstone-web-sg` → **Inbound rules** (only 22 and 80).
3. Browser on `http://<PUBLIC_IP>/` (address bar visible): home page, a prediction result,
   the records list.
4. SSH terminal on the server:
   ```bash
   docker compose ps          # 3 containers, all "healthy"
   docker network ls | grep app-net
   docker images | grep accident-severity
   curl -s http://127.0.0.1:8000/api/health
   ```
5. GitHub → Actions → a `main` run of **Integration & E2E (full stack)** with the jobs
   `e2e → publish → deploy` all green, and the deploy log's E2E PASS lines.

## 6. Cost control and cleanup

- **Billing → Budgets → Create budget** → *Zero spend budget* (or a monthly cost budget of
  1–5 USD) with an e-mail alert.
- After grading: **Instance state → Stop instance** (no compute charge while stopped; the
  disk is still billed a little), or **Terminate** to remove everything. Release any
  Elastic IP that is no longer attached, and delete unused EBS volumes and snapshots.
