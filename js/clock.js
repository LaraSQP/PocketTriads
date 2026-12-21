// ============================================================
// Practice clock
// ============================================================

let clockStart   = null;    // when the clock was last started, null while it is stopped
let clockBefore  = 0;       // milliseconds counted in earlier runs, so a stop can be resumed
let clockTimer   = null;
let clockSeconds = 0;       // what the clock shows, it stays there after stopping
let clockDay     = null;    // the date the shown time belongs to, null after a reset

const PRACTICE_KEY = `${ STORAGE_KEY }-practice`;

// ---------- Practice time of each day ----------

// A date written as 2026-12-16
function DayKey( date )
{
	const Pad = ( number ) => String( number ).padStart( 2, '0' );

	return `${ date.getFullYear() }-${ Pad( date.getMonth() + 1 ) }-${ Pad( date.getDate() ) }`;
}

// The other way around, from 2026-12-16 to a date
function KeyDate( key )
{
	const [ year, month, day ] = key.split( '-' ).map( Number );

	return new Date( year, month - 1, day );
}

// The local date, a new day starts at midnight
function TodayKey()
{
	return DayKey( new Date() );
}

// Keeps only real dates with a sensible number of seconds, for stored and imported records
function CleanPractice( data )
{
	const days = {};

	if( ( data === null ) || ( typeof data !== 'object' ) )
	{
		return days;
	}

	for( const [ day, seconds ] of Object.entries( data ) )
	{
		// A date such as 2026-02-31 would come back as another day
		const isDay     = ( /^20\d{2}-\d{2}-\d{2}$/.test( day ) === true ) && ( DayKey( KeyDate( day ) ) === day );
		const isSeconds = ( Number.isInteger( seconds ) === true ) && ( seconds > 0 ) && ( seconds <= 86400 );

		if( ( isDay === true ) && ( isSeconds === true ) )
		{
			days[ day ] = seconds;
		}
	}

	return days;
}

// The seconds practiced on each day, such as { "2026-12-16": 2063 }
// Read from storage every time, so a second tab of the page never overwrites the first
function LoadPractice()
{
	let saved = null;

	try
	{
		saved = JSON.parse( localStorage.getItem( PRACTICE_KEY ) );
	}
	catch { }

	return CleanPractice( saved );
}

function SavePractice( days )
{
	// Storage can be blocked by browser privacy settings, the clock still works without it
	try
	{
		localStorage.setItem( PRACTICE_KEY, JSON.stringify( days ) );
	}
	catch { }
}

// Adds an imported record to the stored one, the larger time wins on a day that both have
// Importing the same file twice therefore changes nothing
function MergePractice( incoming )
{
	const days = LoadPractice();

	let added   = 0;
	let updated = 0;

	for( const [ day, seconds ] of Object.entries( CleanPractice( incoming ) ) )
	{
		if( ( day in days ) === false )
		{
			added++;
			days[ day ] = seconds;
		}
		else if( seconds > days[ day ] )
		{
			updated++;
			days[ day ] = seconds;
		}
	}

	SavePractice( days );

	return `Practice time: ${ added } days added, ${ updated } days updated`;
}

function PracticedToday()
{
	const days = LoadPractice();
	const day  = TodayKey();

	return ( day in days ) ? days[ day ] : 0;
}

// Adds seconds to today, the clock reports each second as it counts it
function AddPractice( seconds )
{
	const days = LoadPractice();
	const day  = TodayKey();

	days[ day ] = PracticedToday() + seconds;

	SavePractice( days );
}

// ---------- The clock ----------

// Seconds written as 0:00, or as 1:00:00 once an hour has passed
function FormatClock( totalSeconds )
{
	const hours   = Math.floor( totalSeconds / 3600 );
	const minutes = Math.floor( ( totalSeconds % 3600 ) / 60 );
	const seconds = totalSeconds % 60;
	const Pad     = ( number ) => String( number ).padStart( 2, '0' );

	if( hours > 0 )
	{
		return `${ hours }:${ Pad( minutes ) }:${ Pad( seconds ) }`;
	}

	return `${ minutes }:${ Pad( seconds ) }`;
}

function ShowClock()
{
	document.getElementById( 'clock-time' ).textContent = FormatClock( clockSeconds );

	const button = document.getElementById( 'clock-button' );

	button.setAttribute( 'aria-pressed', ( clockStart !== null ) );
}

// Not part of ShowClock, because changing the tooltip every second makes it flicker
function ShowTooltip()
{
	const button = document.getElementById( 'clock-button' );

	button.title = `Practice clock\nPracticed today: ${ FormatClock( PracticedToday() ) }\n`
				   + 'Ctrl + space starts and stops it\nCtrl + shift + space resets it';
}

// Measures from the moment of the press, so a busy page never makes the clock lose time
function UpdateClock()
{
	// A new day has begun since the run started, it starts again from 0:00 and keeps running
	// The time counted so far was already added to its own day, the unseen gap is not counted
	if( ( clockStart !== null ) && ( clockDay !== TodayKey() ) )
	{
		clockDay     = TodayKey();
		clockStart   = Date.now();
		clockBefore  = 0;
		clockSeconds = 0;

		ShowClock();
		ShowTooltip();

		if( IsReportOpen() === true )
		{
			UpdateReport();
		}

		return;
	}

	const seconds = Math.floor( ( clockBefore + Date.now() - clockStart ) / 1000 );

	if( seconds !== clockSeconds )
	{
		// Every second counted on the clock is also added to today
		if( seconds > clockSeconds )
		{
			AddPractice( seconds - clockSeconds );
		}

		clockSeconds = seconds;

		ShowClock();

		if( IsReportOpen() === true )
		{
			UpdateReport();
		}
	}
}

// Starts the clock, or resumes it from where it stopped
function StartClock()
{
	// Resuming on another day than the one the time was counted on starts from 0:00
	if( clockDay !== TodayKey() )
	{
		clockDay     = TodayKey();
		clockBefore  = 0;
		clockSeconds = 0;
	}

	clockStart = Date.now();
	clockTimer = setInterval( UpdateClock, 200 );

	ShowClock();
	ShowTooltip();
}

// Stops the clock and keeps the time on show
function StopClock()
{
	UpdateClock();
	clearInterval( clockTimer );

	clockBefore += Date.now() - clockStart;
	clockStart   = null;
	clockTimer   = null;

	ShowClock();
	ShowTooltip();
}

function ToggleClock()
{
	if( clockStart === null )
	{
		StartClock();
	}
	else
	{
		StopClock();
	}
}

// Stops the clock and takes it back to 0:00
function ResetClock()
{
	// Counts the seconds so far, the day keeps them
	if( clockStart !== null )
	{
		UpdateClock();
	}

	clearInterval( clockTimer );

	clockStart   = null;
	clockBefore  = 0;
	clockTimer   = null;
	clockSeconds = 0;
	clockDay     = null;

	ShowClock();
	ShowTooltip();
}

// The tooltip is brought up to date when the mouse or the keyboard reaches the button
document.getElementById( 'clock-button' ).addEventListener( 'mouseenter', ShowTooltip );
document.getElementById( 'clock-button' ).addEventListener( 'focus',      ShowTooltip );

// Timers are slowed down or paused while the page is hidden, so check the date on the way back
document.addEventListener( 'visibilitychange', () =>
{
	if( ( document.hidden === false ) && ( clockStart !== null ) )
	{
		UpdateClock();
	}
} );

ShowClock();
ShowTooltip();
