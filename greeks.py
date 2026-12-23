"""European Black-Scholes estimates using observed option price and quote time."""
import math,datetime as dt
def model(s,k,t,r,q,v,side):
 root=math.sqrt(t)
 d=(math.log(s/k)+(r-q+v*v/2)*t)/(v*root)
 e=d-v*root
 N=lambda x:.5*math.erfc(-x/math.sqrt(2))
 f=math.exp(-q*t);g=math.exp(-r*t)
 pdf=math.exp(-d*d/2)/math.sqrt(2*math.pi)
 a=side*N(side*d);b=side*N(side*e)
 return [s*f*a-k*g*b,v*100,f*a,f*pdf/(s*v*root),(-s*f*pdf*v/(2*root)-r*k*g*b+q*s*f*a)/365,s*f*pdf*root/100,k*t*g*b/100]
def estimate(spot,expiry,row,r=.06,q=0):
 k,kind,lot,p,oi,stamp=row
 try:
  end=dt.datetime.strptime(expiry,'%d%b%Y').replace(hour=15,minute=30)
  t=(end-dt.datetime.strptime(stamp,'%d-%b-%Y %H:%M:%S')).total_seconds()/31536000
  if min(t,p,k,spot)<=0:return
  fn=lambda v:model(spot,k,t,r,q,v,1 if kind=='CE' else -1)
  lo,hi=.0001,6
  if not fn(lo)[0]<p<fn(hi)[0]:return
  for _ in range(55):
   mid=(lo+hi)/2
   if fn(mid)[0]<p:lo=mid
   else:hi=mid
  return fn(mid)[1:]
 except (ValueError,TypeError,OverflowError):return
