"""App version. release.ps1 bumps this; the updater compares it with the latest GitHub release."""
VERSION = "2.3.1"
REPO = "GiorgosPapam/dumps-player"
# release.ps1 posts to this ntfy.sh topic so running apps hear about a new release instantly.
# The message is only a "check now" signal: updates always come from the GitHub release (checksum verified).
PUSH_TOPIC = "dumpsplayer-06f280aa3f57ea6a"
