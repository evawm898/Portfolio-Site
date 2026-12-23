#!/bin/bash
# vw.sh frames.json out.png "t1,t2,..." [shots options]
F=$1; O=$2; T=$3; shift 3
node --no-warnings -e "
const fs=require('fs');let F=JSON.parse(fs.readFileSync('$F')); F=F.frames||F;
const pick='$T'.split(',').map(Number);
fs.writeFileSync('$O.json',JSON.stringify(pick.map(t=>{const f=F.reduce((a,b)=>Math.abs(b.t-t)<Math.abs(a.t-t)?b:a);return {X:f.t,eye:f.eye,needles:f.needles,yarns:f.yarns.map((y,i)=>({id:y.id,p:y.p}))}})));"
N=$(echo $T | tr ',' '\n' | wc -l)
node --no-warnings shots.mjs $O.json $O count=$N "$@"; rm -f $O.json
