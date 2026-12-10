// Stand-in for the agent-browser binary: echoes its argv and stdin as the JSON envelope ab() reads.
const argv = process.argv.slice(2);
if (argv.includes("hang")) setTimeout(() => {}, 60000);
else {
  let stdin = "";
  process.stdin.on("data", (c) => (stdin += c));
  process.stdin.on("end", () => console.log(JSON.stringify({ success: true, data: { argv, stdin } })));
  if (process.stdin.isTTY) process.stdin.emit("end");
}
