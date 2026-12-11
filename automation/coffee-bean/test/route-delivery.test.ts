import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPaseoDelivery } from "../src/lark/paseo-delivery.ts";

for (const initialEffort of ["high", "medium"])
 for (const pinShape of ["phase2", "phase4"])
  test(`delivery pins ${initialEffort} and resumes the ${pinShape} claim`, async () => {
    const dir = mkdtempSync(join(tmpdir(), "delivery-new-")),
      bin = join(dir, "bin"),
      home = join(dir, "home"),
      checkout = join(dir, "state", "owner", "repo", "7", "checkout");
    mkdirSync(bin);
    mkdirSync(home);
    const fake = `#!/usr/bin/env node\nconst fs=require('fs'), path=require('path'), a=process.argv.slice(2), n=path.basename(process.argv[1]), h=${JSON.stringify(
      home,
    )}, c=${JSON.stringify(
      checkout,
    )}; let result;\nif(n==='gh') { if(a[0]==='api') result={default_branch:'main'}; else {fs.mkdirSync(c,{recursive:true});fs.writeFileSync(h+'/branch','main');fs.appendFileSync(h+'/clones','x');result='';} }\nif(n==='git') { if(a[0]==='-C' && a[2]==='cat-file' && a[3]==='-t') result='commit'; else if(a[0]==='-C' && a[2]==='cat-file' && a[3]==='blob') result=JSON.stringify({schemaVersion:1,requiredChecks:['unit-tests'],models:fs.existsSync(h+'/bad-effort')?{coordinator:{effort:'none'}}:{review:{model:'pi/sol',effort:'high'}}}); else if(a[0]==='-C' && a[2]==='ls-tree') result=a[5]==='.coffee-bean'?'040000 tree '+ 'd'.repeat(40)+'\\t.coffee-bean':'100644 blob '+ 'e'.repeat(40)+'\\t.coffee-bean/config.json'; else if(a[0]==='remote') result='https://github.com/owner/repo.git'; else if(a[0]==='branch') result=fs.readFileSync(h+'/branch','utf8'); else if(a[0]==='status') result=''; else if(a[0]==='switch') {fs.writeFileSync(h+'/branch',a[2]);result='';} else if(a[1]==='--show-toplevel') result=c; else result='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'; }\nif(n==='paseo') { if(a[0]==='workspace'&&a[1]==='ls') result=fs.existsSync(h+'/malformed')?[null,{workspaceId:42,cwd:c,isolation:'local'}]:fs.existsSync(h+'/workspace')?[{workspaceId:'w',cwd:c,isolation:'local'}]:[]; else if(a[0]==='workspace'&&a[1]==='create') {fs.writeFileSync(h+'/workspace','x');result={workspaceId:'w'};} else if(a[0]==='run') {fs.appendFileSync(h+'/launches','x');fs.writeFileSync(h+'/model',a[a.indexOf('--model')+1]);fs.writeFileSync(h+'/effort',a[a.indexOf('--thinking')+1]);result={agentId:'new-agent'};} else if(a[0]==='inspect') result={Cwd:c,Provider:'claude',Model:fs.readFileSync(h+'/model','utf8'),Thinking:fs.readFileSync(h+'/effort','utf8'),Mode:'auto'}; else if(a[0]==='logs') result={agentId:'new-agent',items:[]}; else throw Error(a); }\nconsole.log(typeof result==='string'?result:JSON.stringify(result));`;
    for (const name of ["git", "gh", "paseo"]) {
      writeFileSync(join(bin, name), fake, { mode: 0o755 });
    }
    const saved = {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
    };
    Object.assign(process.env, {
      PATH: bin + ":" + saved.PATH,
      HOME: home,
      XDG_CONFIG_HOME: join(home, ".config"),
    });
    try {
      const d = createPaseoDelivery({
          repo: "owner/repo",
          stateDir: join(dir, "state"),
        }),
        job = {
          root: "r",
          issueUrl: "https://github.com/owner/repo/issues/7",
          request: "r",
          accepted: "Decide the rollout order together.\n\nRun length: long",
        };
      mkdirSync(join(home, ".config", "coffee-bean"), { recursive: true });
      const hostFile = join(home, ".config", "coffee-bean", "routes.json");
      writeFileSync(
        hostFile,
        JSON.stringify({
          schemaVersion: 1,
          roles: { "coordinator-long": { effort: initialEffort } },
        }),
      );
      writeFileSync(join(home, "bad-effort"), "x");
      await assert.rejects(d.advance(job), /coordinator.effort/);
      assert.equal(existsSync(join(home, "launches")), false);
      rmSync(join(home, "bad-effort"));
      writeFileSync(join(home, "malformed"), "x");
      assert.equal((await d.advance(job)).state, "blocked");
      rmSync(join(home, "malformed"));
      const forgedFile = join(dir, "state", "owner", "repo", "7", "routes.json");
      const priorPin = JSON.parse(readFileSync(forgedFile, "utf8"));
      if (pinShape === "phase2") for (const role of Object.values(priorPin.routes) as any[]) { delete role.candidates; delete role.effortDowngrade; }
      assert.equal(Array.isArray(priorPin.routes["coordinator-long"].candidates), pinShape === "phase4");
      const originalPin = JSON.stringify(priorPin) + "\n";
      writeFileSync(forgedFile, originalPin);
      const forged = JSON.parse(originalPin);
      forged.routes["coordinator-short"].route.fast = true;
      writeFileSync(forgedFile, JSON.stringify(forged));
      await assert.rejects(d.advance(job), /coordinator does not support a fast setting/);
      assert.equal(existsSync(join(home, "launches")), false);
      assert.equal(existsSync(join(dir, "state", "owner", "repo", "7", "handoffs")), false);
      writeFileSync(forgedFile, originalPin);
      writeFileSync(hostFile, initialEffort === "medium" ? "{" : JSON.stringify({ schemaVersion: 1, roles: { "coordinator-long": { effort: "low" } } }));
      assert.deepEqual(await d.advance(job), {
        state: "running",
        runId: "new-agent",
      });
      const routeFile = join(dir, "state", "owner", "repo", "7", "routes.json");
      const pinnedRoutes = JSON.parse(readFileSync(routeFile, "utf8"));
      assert.equal(pinnedRoutes.routes["coordinator-long"].route.effort, initialEffort);
      assert.equal(pinnedRoutes.routes["coordinator-long"].sources.effort, "host");
      assert.equal(readFileSync(join(home, "effort"), "utf8"), initialEffort);
      const handoffs = join(dir, "state", "owner", "repo", "7", "handoffs");
      const claim = readdirSync(handoffs).find((name) => /^[0-9a-f]{64}\.json$/.test(name))!;
      assert.equal(JSON.parse(readFileSync(join(handoffs, claim), "utf8")).effort, initialEffort);
      writeFileSync(
        hostFile,
        JSON.stringify({ schemaVersion: 1, roles: { "coordinator-long": { effort: "low" } } }),
      );
      assert.deepEqual(await d.advance(job), { state: "running", runId: "new-agent" });
      assert.deepEqual(JSON.parse(readFileSync(routeFile, "utf8")), pinnedRoutes);
      if (initialEffort === "high") {
        rmSync(hostFile);
        rmSync(routeFile);
        assert.deepEqual(await d.advance(job), { state: "running", runId: "new-agent" });
        assert.throws(() => readFileSync(routeFile), { code: "ENOENT" });
      }
      assert.equal(readFileSync(join(home, "clones"), "utf8"), "x");
      assert.equal(readFileSync(join(home, "launches"), "utf8"), "x");
      assert.equal(readFileSync(join(home, "model"), "utf8"), "claude-opus-5-5");
      const pin = JSON.parse(
        readFileSync(join(dir, "state", "owner", "repo", "7", "required-checks.json"), "utf8"),
      );
      assert.deepEqual(pin.required_checks, ["unit-tests", "confirmed-acceptance"]);
      assert.deepEqual(pin.models.review, { model: "pi/sol", effort: "high" });
    } finally {
      Object.assign(process.env, { PATH: saved.PATH, HOME: saved.HOME });
      if (saved.XDG_CONFIG_HOME === undefined) delete process.env.XDG_CONFIG_HOME;
      else process.env.XDG_CONFIG_HOME = saved.XDG_CONFIG_HOME;
      rmSync(dir, { recursive: true, force: true });
    }
  });
