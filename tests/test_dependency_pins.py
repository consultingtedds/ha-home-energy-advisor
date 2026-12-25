"""Drift guards for tool versions that are pinned in more than one file.

These versions are recorded in more than one place, and nothing in the
toolchain relates the copies, so they drift silently:

* ``pytest-homeassistant-custom-component`` is pinned in
  ``requirements_test.txt`` and again in the CI test matrix - and the test job
  installs the matrix value *over* the requirements one. Bumping the
  requirements file alone is therefore undone in the only job that runs the
  suite, which then passes against a Home Assistant nobody declared.
* ``ruff`` is pinned in ``requirements_test.txt`` and again as the
  ``ruff-pre-commit`` rev. Bumping one alone leaves the local hook formatting
  code the way CI then refuses to accept.
* ``home-assistant-frontend`` is pinned in ``requirements_test.txt`` and again,
  authoritatively, by the pinned Home Assistant's own frontend manifest. phacc
  does not install it, so nothing resolves the two: a phacc bump moves what Home
  Assistant asks for while the requirements file stays put, and the card tests
  then run against a frontend that release never shipped with.
* ``habluetooth`` has the same shape as the frontend: the pinned Home
  Assistant's Bluetooth manifest declares it, and nothing installs that version
  for us. phacc patches its internals for every test, so a release Home
  Assistant never shipped with errors the whole suite at setup (HEA-342).
* The **minimum Home Assistant version** is stated in ``README.md``, where a
  household reads it, and again in ``hacs.json``, where HACS enforces it. A
  README naming an older release sends somebody to an install HACS will refuse.
  This pair drifted the moment the floor moved (ADR-0023).

Dependabot ignores the first pair (a phacc bump is a supported-floor decision,
not a chore) and bumps the second. A ruff PR therefore arrives red until its
pre-commit rev is updated on the same branch - that is the intended signal,
not a fault. See HEA-71.

The parser tests below are not ceremony. The failure that would matter most
here is a silent one: a matcher that quietly stops matching would make every
drift check pass vacuously. Each parser is therefore pinned on what it returns
when the version it looks for is absent.
"""

from __future__ import annotations

import json
import re
from importlib import metadata
from pathlib import Path
from typing import Any, Final

import yaml
from homeassistant import components
from homeassistant.components import frontend

REPO_ROOT: Final = Path(__file__).parent.parent
PHACC: Final = "pytest-homeassistant-custom-component"
RUFF_PRE_COMMIT_REPO: Final = "https://github.com/astral-sh/ruff-pre-commit"
FRONTEND: Final = "home-assistant-frontend"
HABLUETOOTH: Final = "habluetooth"


def requirement_pin(requirements: str, package: str) -> str | None:
    """Return the version ``package`` is pinned to, or None if it is absent."""
    match = re.search(
        rf"^{re.escape(package)}==(\S+)\s*$", requirements, flags=re.MULTILINE
    )
    return match.group(1) if match else None


def ci_matrix_phacc_pins(workflow: str) -> list[str]:
    """Return the phacc pin from every entry of the CI test matrix."""
    document: dict[str, Any] = yaml.safe_load(workflow)
    include = document["jobs"]["test"]["strategy"]["matrix"]["include"]
    return [str(entry["phacc"]) for entry in include if "phacc" in entry]


def manifest_requirement(manifest: str, package: str) -> str | None:
    """Return the version an integration manifest requires, or None if absent."""
    requirements: list[str] = json.loads(manifest).get("requirements", [])
    prefix = f"{package}=="
    for requirement in requirements:
        if requirement.startswith(prefix):
            return requirement.removeprefix(prefix)
    return None


def readme_minimum_ha(readme: str) -> str | None:
    """Return the Home Assistant version the README tells a household it needs."""
    match = re.search(
        r"^- Home Assistant (\S+) or newer\.$", readme, flags=re.MULTILINE
    )
    return match.group(1) if match else None


def hacs_minimum_ha(hacs: str) -> str | None:
    """Return the minimum Home Assistant version HACS will install against."""
    declared: object = json.loads(hacs).get("homeassistant")
    return declared if isinstance(declared, str) else None


def pre_commit_rev(config: str, repo: str) -> str | None:
    """Return the rev ``repo`` is pinned to, or None if it is not configured."""
    document: dict[str, Any] = yaml.safe_load(config)
    for entry in document["repos"]:
        if entry["repo"] == repo:
            return str(entry["rev"])
    return None


def test_requirement_pin_reads_the_version_for_the_named_package() -> None:
    # Given - a requirements file pinning ruff alongside the other tools
    requirements = f"{PHACC}==0.13.346\n\nruff==0.15.21\nmypy==2.2.0\n"

    # When - the ruff pin is read
    pin = requirement_pin(requirements, "ruff")

    # Then
    assert pin == "0.15.21"


def test_requirement_pin_is_none_when_the_package_is_absent() -> None:
    # Given - a requirements file with no ruff pin at all
    requirements = "mypy==2.2.0\n"

    # When / Then - a missing pin must be visible, not silently treated as a match
    assert requirement_pin(requirements, "ruff") is None


def test_requirement_pin_ignores_a_package_whose_name_merely_starts_the_same() -> None:
    # Given - a requirements file pinning ruff-lsp but not ruff itself
    requirements = "ruff-lsp==0.0.62\n"

    # When / Then - matching the wrong line would compare two unrelated versions
    assert requirement_pin(requirements, "ruff") is None


def test_ci_matrix_phacc_pins_reads_the_pin_from_every_matrix_entry() -> None:
    # Given - a test job whose matrix covers a supported floor and the latest
    workflow = """
jobs:
  test:
    strategy:
      matrix:
        include:
          - ha-version: "2026.6.1"
            phacc: "0.13.300"
          - ha-version: "2026.7.2"
            phacc: "0.13.346"
"""

    # When - the matrix pins are read
    pins = ci_matrix_phacc_pins(workflow)

    # Then
    assert pins == ["0.13.300", "0.13.346"]


def test_ci_matrix_phacc_pins_is_empty_when_no_entry_pins_phacc() -> None:
    # Given - a matrix that varies something other than the phacc version
    workflow = """
jobs:
  test:
    strategy:
      matrix:
        include:
          - python-version: "3.14"
"""

    # When / Then - an empty result must fail the drift check, not satisfy it
    assert ci_matrix_phacc_pins(workflow) == []


def test_manifest_requirement_reads_the_version_for_the_named_package() -> None:
    # Given - an integration manifest requiring the frontend package
    manifest = json.dumps(
        {"domain": "frontend", "requirements": [f"{FRONTEND}==20260624.5"]}
    )

    # When - the requirement is read
    requirement = manifest_requirement(manifest, FRONTEND)

    # Then
    assert requirement == "20260624.5"


def test_manifest_requirement_is_none_when_the_package_is_absent() -> None:
    # Given - a manifest that requires something else entirely
    manifest = json.dumps({"domain": "lovelace", "requirements": ["some-other==1.0"]})

    # When / Then - a missing requirement must be visible, not read as a match
    assert manifest_requirement(manifest, FRONTEND) is None


def test_pre_commit_rev_reads_the_rev_pinned_for_the_named_repo() -> None:
    # Given - a hook config pinning ruff-pre-commit among other repos
    config = f"""
repos:
  - repo: {RUFF_PRE_COMMIT_REPO}
    rev: v0.15.21
    hooks:
      - id: ruff-check
  - repo: https://github.com/pre-commit/pre-commit-hooks
    rev: v6.0.0
    hooks:
      - id: check-yaml
"""

    # When - the ruff rev is read
    rev = pre_commit_rev(config, RUFF_PRE_COMMIT_REPO)

    # Then
    assert rev == "v0.15.21"


def test_pre_commit_rev_is_none_when_the_repo_is_not_configured() -> None:
    # Given - a hook config with no ruff hook at all
    config = """
repos:
  - repo: https://github.com/pre-commit/pre-commit-hooks
    rev: v6.0.0
    hooks:
      - id: check-yaml
"""

    # When / Then - a missing repo must be visible, not silently treated as a match
    assert pre_commit_rev(config, RUFF_PRE_COMMIT_REPO) is None


def test_a_matrix_that_never_learned_the_requirements_pin_reads_as_drift() -> None:
    # Given - requirements bumped to a phacc the CI matrix was never updated to
    requirements = f"{PHACC}==0.13.400\n"
    workflow = """
jobs:
  test:
    strategy:
      matrix:
        include:
          - ha-version: "2026.7.2"
            phacc: "0.13.346"
"""

    # When / Then - the same expression the repo-wide check asserts, on the
    # half-applied bump it exists to catch
    assert requirement_pin(requirements, PHACC) not in ci_matrix_phacc_pins(workflow)


def test_a_pre_commit_rev_left_behind_by_a_ruff_bump_reads_as_drift() -> None:
    # Given - requirements bumped to a ruff the commit hook still lags behind
    requirements = "ruff==0.16.0\n"
    config = f"""
repos:
  - repo: {RUFF_PRE_COMMIT_REPO}
    rev: v0.15.21
    hooks:
      - id: ruff-check
"""

    # When / Then - the shape every Dependabot ruff PR arrives in
    assert pre_commit_rev(config, RUFF_PRE_COMMIT_REPO) != (
        f"v{requirement_pin(requirements, 'ruff')}"
    )


def test_a_frontend_pin_left_behind_by_a_phacc_bump_reads_as_drift() -> None:
    # Given - a Home Assistant moved on by a phacc bump, and a requirements file
    # still pinning the frontend that shipped with the release before it
    requirements = f"{FRONTEND}==20260624.5\n"
    manifest = json.dumps(
        {"domain": "frontend", "requirements": [f"{FRONTEND}==20260729.5"]}
    )

    # When / Then - the same expression the repo-wide check asserts, on the
    # half-applied bump it exists to catch
    assert requirement_pin(requirements, FRONTEND) != manifest_requirement(
        manifest, FRONTEND
    )


def test_phacc_pin_in_requirements_is_one_the_ci_matrix_actually_tests() -> None:
    # Given - the pin contributors install, and the pins CI runs the suite against
    requirements = (REPO_ROOT / "requirements_test.txt").read_text(encoding="utf-8")
    workflow = (REPO_ROOT / ".github" / "workflows" / "ci.yml").read_text(
        encoding="utf-8"
    )
    pinned = requirement_pin(requirements, PHACC)
    matrix_pins = ci_matrix_phacc_pins(workflow)

    # Then - the test job force-installs a matrix pin over the requirements one,
    # so a version absent from the matrix is a version nothing ever tests. The
    # matrix may hold more entries than this; it must hold at least this one.
    assert pinned is not None
    assert pinned in matrix_pins


def test_the_installed_frontend_is_the_one_this_home_assistant_asks_for() -> None:
    # Given - the frontend actually importable in this environment, and the one
    # the Home Assistant actually installed declares for itself
    installed = metadata.version(FRONTEND)
    manifest = (Path(frontend.__file__).parent / "manifest.json").read_text(
        encoding="utf-8"
    )
    declared = manifest_requirement(manifest, FRONTEND)

    # Then - the card tests boot the real frontend component, so a mismatch runs
    # them against a build that Home Assistant release never shipped with.
    #
    # Asserted on what is *installed* rather than on what `requirements_test.txt`
    # pins, because those are the same thing only in the job that installs from
    # that file alone. The supported-version matrix installs a different Home
    # Assistant over the top (ADR-0023), and a pin comparison there fails on a
    # mismatch that is not real while missing the one that is. This holds in
    # every job, and it is the obligation the card tests actually depend on.
    assert declared is not None
    assert installed == declared


def test_the_installed_habluetooth_is_the_one_this_home_assistant_asks_for() -> None:
    # Given - the habluetooth actually importable here, and the one the
    # installed Home Assistant's Bluetooth integration declares for itself
    installed = metadata.version(HABLUETOOTH)
    bluetooth = Path(components.__file__).parent / "bluetooth"
    manifest = (bluetooth / "manifest.json").read_text(encoding="utf-8")
    declared = manifest_requirement(manifest, HABLUETOOTH)

    # Then - phacc patches habluetooth internals for every test, so a release
    # Home Assistant never shipped with can error the whole suite at setup.
    # pip does not apply Home Assistant's own constraints, and the only other
    # requirement on it is an open lower bound, so without a pin the newest
    # release is what gets installed (HEA-342). Asserted on what is installed,
    # for the same reason as the frontend check above.
    assert declared is not None
    assert installed == declared


def test_readme_minimum_ha_reads_the_version_the_requirements_line_states() -> None:
    # Given - the requirements section a household reads before installing
    readme = "## What you need\n\n- Home Assistant 2026.9 or newer.\n- A grid.\n"

    # When / Then
    assert readme_minimum_ha(readme) == "2026.9"


def test_readme_minimum_ha_is_none_when_no_line_states_one() -> None:
    # Given - a README that never names a Home Assistant version
    readme = "## What you need\n\n- A grid connection.\n"

    # When / Then - a missing line must be visible, not read as agreement
    assert readme_minimum_ha(readme) is None


def test_hacs_minimum_ha_is_none_when_the_key_is_absent() -> None:
    # Given - a hacs.json declaring no floor at all, which HACS permits
    hacs = json.dumps({"name": "Home Energy Advisor"})

    # When / Then - absent is not the same as matching whatever the README says
    assert hacs_minimum_ha(hacs) is None


def test_the_readme_promises_the_home_assistant_hacs_will_install_against() -> None:
    # Given - the floor a household reads, and the floor HACS enforces
    readme = (REPO_ROOT / "README.md").read_text(encoding="utf-8")
    hacs = (REPO_ROOT / "hacs.json").read_text(encoding="utf-8")
    promised = readme_minimum_ha(readme)
    enforced = hacs_minimum_ha(hacs)

    # Then - HACS refuses to install below its own floor, so a README naming an
    # older one sends a household to an install that cannot happen (ADR-0023).
    # Compared as a prefix: the README names a release series, `hacs.json` the
    # exact build, and "2026.9 or newer" is the honest way to say 2026.9.1.
    assert promised is not None
    assert enforced is not None
    assert enforced.startswith(promised)


def test_ruff_pin_in_requirements_matches_the_pre_commit_hook_rev() -> None:
    # Given - the ruff CI runs and the ruff the local commit hook runs
    requirements = (REPO_ROOT / "requirements_test.txt").read_text(encoding="utf-8")
    config = (REPO_ROOT / ".pre-commit-config.yaml").read_text(encoding="utf-8")
    pinned = requirement_pin(requirements, "ruff")
    rev = pre_commit_rev(config, RUFF_PRE_COMMIT_REPO)

    # Then - two ruff versions means the hook reformats what CI rejects. The rev
    # carries a leading "v" that the requirements pin does not.
    assert pinned is not None
    assert rev == f"v{pinned}"
