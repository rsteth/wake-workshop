# Checks

These are the checks the workshop bench runs on a dropped file, run here on world folders.
They run by themselves on every push and pull request.

To run them on your own computer, with Node 22 or newer:

```
cd checks
npm install
node check-world.mjs --root .. --all
```

`FIX` marks something that must be fixed before a world can go to the workshop. `note`
marks something to weigh, such as a file that is heavy for a phone.
