# Ansible: monitoring tools in the app containers (Module 5)

`install_monitoring.yml` installs basic monitoring and troubleshooting tools
(`curl`, `htop`, `net-tools` for `netstat`, `procps` for `ps`/`top`) into all
three running containers of the stack in one run, checks that they work and prints
a short summary per container.

| File | Purpose |
|---|---|
| `ansible.cfg` | uses `inventory.ini`, Python auto-discovery, no host-key prompts, YAML output |
| `inventory.ini` | group `app_containers`: `research-frontend`, `research-backend-php`, `research-ml-service` (connection `community.docker.docker`, i.e. `docker exec`, as root); a commented `ec2` SSH group with placeholders |
| `install_monitoring.yml` | the playbook |

## What the playbook does

1. **Bootstrap Python** with the `raw` module, only where it is missing.
   `php:8.4-apache` and `nginx:stable` are Debian images without Python;
   Ansible modules need it (plus `python3-apt` for the apt module).
   `python:3.14-slim` gets only the apt bindings. The script prints
   `PYTHON_PRESENT` or `PYTHON_INSTALLED` and `changed_when` uses that marker, so the
   task is "ok" (not "changed") once Python is there.
2. **Gather facts** (minimal subset: OS family, distribution, Python).
3. **Install** `curl htop net-tools procps` with `ansible.builtin.apt`
   (`state: present`, `update_cache: true`, `cache_valid_time: 3600`,
   no recommends). An Alpine fallback (`ansible.builtin.package`) is included in
   case a container is ever Alpine-based.
4. **Verify**: runs `htop --version`, `curl --version`, `netstat --version`,
   `ps --version` (`changed_when: false`) and asserts each one answered.
5. **Summary**: one debug message per container (OS, whether Python was
   bootstrapped, first line of each tool's version output).

Every task is idempotent, so **a second run reports `changed=0`** on all hosts.

## Requirements (control machine)

- `ansible-core` 2.15+ (tested syntax with ansible-core 2.22) and the
  `community.docker` collection (included in the full `ansible` package; otherwise
  `ansible-galaxy collection install community.docker`).
- The `docker` CLI, able to reach the Docker daemon that runs the containers.
- The containers must be running. They need internet access on the first run
  (apt downloads, a few tens of MB for Python in the PHP and nginx containers).

## Run locally (Docker Desktop)

```bash
# from the repository root
docker compose up -d
docker compose ps                     # three containers, Up (healthy)

cd ansible
ansible-inventory --graph             # shows app_containers and its three hosts
ansible-playbook --syntax-check install_monitoring.yml
ansible-playbook install_monitoring.yml   # run 1: changed > 0 (Python + tools installed)
ansible-playbook install_monitoring.yml   # run 2: changed=0 on every host (idempotent)

# check by hand
docker exec research-backend-php netstat -tln
docker exec -it research-ml-service htop
```

Expected recap of the second run:

```
research-backend-php : ok=6  changed=0  unreachable=0  failed=0  skipped=1 ...
research-frontend    : ok=6  changed=0  unreachable=0  failed=0  skipped=1 ...
research-ml-service  : ok=6  changed=0  unreachable=0  failed=0  skipped=1 ...
```

(`skipped=1` is the Alpine-only task.)

## Run on the EC2 instance

The containers on EC2 have the same names, so the same inventory works. Two options:

**A. Run Ansible on the instance**

```bash
ssh -i ~/.ssh/<KEY_NAME>.pem ubuntu@<EC2_PUBLIC_IP>
sudo apt-get update && sudo apt-get install -y ansible   # includes community.docker
#   or: sudo apt-get install -y pipx && pipx install --include-deps ansible
cd ~/accident-severity-cicd/ansible       # wherever the repo / this folder was copied
ansible-playbook install_monitoring.yml   # add `sudo` if ubuntu is not in the docker group
ansible-playbook install_monitoring.yml   # second run: changed=0
```

**B. Run from your laptop over SSH, using the remote Docker daemon**

The `community.docker.docker` connection uses the docker CLI, which honours
`DOCKER_HOST`:

```bash
export DOCKER_HOST=ssh://ubuntu@<EC2_PUBLIC_IP>   # key must be loaded in ssh-agent / ~/.ssh/config
docker ps                                         # should list the three research-* containers
cd ansible && ansible-playbook install_monitoring.yml
unset DOCKER_HOST
```

The commented `[ec2]` group in `inventory.ini` is for managing the instance
itself over SSH (for example installing Docker); fill in the placeholders to use it.

## Important: this is runtime configuration

Packages are installed **into the running containers**, not into the images.
When a container is recreated (`docker compose up` after an image change,
`docker compose down && up`, a new deployment), the tools are gone and the
playbook has to be run again. That is intended here: the images stay small and
production-like, and Ansible applies the troubleshooting tooling as runtime
configuration management whenever it is needed. Anything that must always be in
the container belongs in the Dockerfile instead.
