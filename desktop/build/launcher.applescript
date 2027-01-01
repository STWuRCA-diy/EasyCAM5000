on run
	set resPath to POSIX path of (path to me) & "Contents/Resources/"
	set launchSh to quoted form of (resPath & "launch.sh")
	-- run without waiting (server stays up)
	do shell script launchSh
end run
