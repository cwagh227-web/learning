# Notes App: 3-tier deployment on EC2 and RDS

```
Browser --80--> [ web: nginx ] --3000--> [ api: Node.js ] --3306--> [ MySQL ]
                 \________ EC2, in Docker ________/                    RDS
```

| Tier | Folder | On your PC | On AWS |
|---|---|---|---|
| Web | `frontend/` | container | container on EC2 |
| API | `backend/` | container | container on EC2 |
| Database | none | MySQL container | RDS MySQL |

The code is the same in both places. Only the `DB_*` settings change.

## Part 1: Run it on your PC

```bash
docker compose up -d --build
docker compose logs api
```

Open http://localhost:8080 and add a note. The first start can take a minute,
and "Database not ready" lines in the log are normal while MySQL starts.

Stop it with `docker compose down`. Notes are kept in a volume; add `-v` to delete them too.

## Part 2: Push to GitHub

```bash
git add .
git commit -m "Add notes app"
git push
```

`.env` is in `.gitignore`. Never commit it, because it holds your database password.

## Part 3: Create the AWS resources

EC2 and RDS can cost money while they exist. Check the console's cost estimate,
and do Part 6 when you finish. Keep everything in one region and in the default VPC.

### 3.1 Security groups (EC2 console > Security Groups)

Create `notes-ec2-sg` first, then `notes-rds-sg`.

| Group | Inbound rule | Source |
|---|---|---|
| `notes-ec2-sg` | SSH, 22 | My IP |
| `notes-ec2-sg` | HTTP, 80 | My IP (or 0.0.0.0/0 to let anyone open it) |
| `notes-rds-sg` | MySQL/Aurora, 3306 | the `notes-ec2-sg` group |

The last rule is the key idea: only servers in `notes-ec2-sg` can reach the database.

The app has no login, so anyone who can open the page can add and delete notes.

### 3.2 RDS (RDS console > Create database)

- Engine: MySQL 8.4. Template: Free tier, or Dev/Test if you do not see it
- Deployment: single instance. Class: `db.t3.micro` or `db.t4g.micro`
- Master username: `admin`. Credentials: self managed. Use a long password of letters and numbers only
- VPC: default. Public access: **No**. Security group: `notes-rds-sg` (remove `default`)
- Additional configuration > Initial database name: `appdb` (easy to miss)

Wait for "Available", then copy the **Endpoint**.

### 3.3 EC2 (EC2 console > Launch instance)

- Image: Ubuntu Server 24.04 LTS. Type: `t3.micro`
- Key pair: create one and download the `.pem` file
- Network: default VPC, auto-assign public IP enabled, security group `notes-ec2-sg`

## Part 4: Deploy

Connect from your PC, in the folder holding the key:

```bash
ssh -i your-key.pem ubuntu@EC2_PUBLIC_IP
```

Install Docker on the server:

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-v2 docker-buildx git
sudo usermod -aG docker ubuntu
exit
```

Connect again so the group change takes effect, then:

```bash
git clone https://github.com/cwagh227-web/learning.git
cd learning/notes-app
cp .env.example .env
nano .env        # set DB_HOST to the RDS endpoint, and DB_PASSWORD
chmod 600 .env
docker compose -f compose.prod.yaml up -d --build
docker compose -f compose.prod.yaml logs api
```

If the repository is private, GitHub will ask for a username and a personal access token.

Open `http://EC2_PUBLIC_IP` (http, not https). The page should show your RDS endpoint.

**Prove the data is in RDS:** add a note, run
`docker compose -f compose.prod.yaml down`, then `up -d` again. The note is still there.

## Part 5: Release a change

Edit and push from your PC, then on EC2:

```bash
cd ~/learning/notes-app
git pull
docker compose -f compose.prod.yaml up -d --build
```

## Troubleshooting

| What you see | Likely cause |
|---|---|
| SSH or the page times out | `notes-ec2-sg` rules, or your home IP changed |
| `ETIMEDOUT` in the API log | `notes-rds-sg` does not allow 3306 from `notes-ec2-sg` |
| `ENOTFOUND` | wrong `DB_HOST` |
| `ER_ACCESS_DENIED_ERROR` | wrong `DB_USER` or `DB_PASSWORD` |
| `ER_BAD_DB_ERROR` | initial database name was not set (see below) |
| 502 on the page | the API is not running or has not reached the database; read its log |

After changing `.env`, run the `up -d` command again.

To create a missing database from EC2:

```bash
sudo apt install -y mysql-client
mysql -h YOUR_RDS_ENDPOINT -u admin -p -e "CREATE DATABASE appdb"
```

## Part 6: Clean up

1. RDS: delete the database. Skip the final snapshot and automated backups if you do not need the data.
2. EC2: **terminate** the instance (stopping it still leaves the disk billed).
3. Delete `notes-rds-sg`, then `notes-ec2-sg`.
4. Check RDS > Snapshots and EC2 > Volumes for leftovers.
