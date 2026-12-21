// ============================================================
// Practice report
// ============================================================

const MONTH_NAMES = [
	'January', 'February', 'March', 'April', 'May', 'June',
	'July', 'August', 'September', 'October', 'November', 'December'
];

let calendarState      = '';       // tells whether the calendar on show is out of date
let isCalendarExpanded = false;    // whether the older months are on show

function IsReportOpen()
{
	return document.querySelector( 'main' ).classList.contains( 'reporting' );
}

// A number written as 1,234
function WithCommas( number )
{
	return number.toLocaleString( 'en-US' );
}

// A time written as 3 h 12 min, 12 min or 40 s
function FormatDuration( totalSeconds )
{
	const seconds = Math.floor( totalSeconds );
	const hours   = Math.floor( seconds / 3600 );
	const minutes = Math.floor( ( seconds % 3600 ) / 60 );

	if( hours > 0 )
	{
		return `${ WithCommas( hours ) } h ${ minutes } min`;
	}
	else if( minutes > 0 )
	{
		return `${ minutes } min`;
	}

	return `${ seconds } s`;
}

// ---------- Statistics ----------

// The days that the page counts, anything dated after today is left out
function PracticeUpToToday()
{
	const today = TodayKey();

	return Object.entries( LoadPractice() )
				 .filter( ( [ day ] ) => ( day <= today ) )
				 .sort();
}

// Total time from one date to another, both included
function SumBetween( entries, from, to )
{
	const first = DayKey( from );
	const last  = DayKey( to );

	let total = 0;

	for( const [ day, seconds ] of entries )
	{
		if( ( day >= first )
			&& ( day <= last ) )
		{
			total += seconds;
		}
	}

	return total;
}

// The number of days in a row, ending today, or yesterday while today is still empty
function CurrentStreak( days )
{
	const date = new Date();

	let streak = 0;

	if( ( DayKey( date ) in days ) === false )
	{
		date.setDate( date.getDate() - 1 );
	}

	while( ( DayKey( date ) in days ) === true )
	{
		streak++;
		date.setDate( date.getDate() - 1 );
	}

	return streak;
}

function LongestStreak( entries )
{
	let longest  = 0;
	let streak   = 0;
	let expected = '';

	for( const [ day ] of entries )
	{
		const next = KeyDate( day );

		streak  = ( day === expected ) ? streak + 1 : 1;
		longest = Math.max( longest, streak );

		next.setDate( next.getDate() + 1 );
		expected = DayKey( next );
	}

	return longest;
}

// This period against the same number of days of the one before it
function Difference( now, before )
{
	const sign = ( now >= before ) ? '+' : '−';

	return `${ sign }${ FormatDuration( Math.abs( now - before ) ) }`;
}

// Pairs of name and value, in the order they are shown
function ReportStats()
{
	const entries = PracticeUpToToday();
	const days    = Object.fromEntries( entries );
	const now     = new Date();
	const year    = now.getFullYear();
	const month   = now.getMonth();
	const date    = now.getDate();
	const weekDay = now.getDay();
	const today   = new Date( year, month, date );

	// Weeks start on Sunday
	const weekStart    = new Date( year, month, date - weekDay );
	const lastStart    = new Date( year, month, date - weekDay - 7 );
	const lastEnd      = new Date( year, month, date - 7 );
	const monthStart   = new Date( year, month, 1 );
	const prevStart    = new Date( year, month - 1, 1 );
	const prevLength   = new Date( year, month, 0 ).getDate();
	const prevEnd      = new Date( year, month - 1, Math.min( date, prevLength ) );
	const firstDay     = ( entries.length > 0 ) ? entries[ 0 ][ 0 ] : TodayKey();
	const sinceStart   = Math.round( ( today - KeyDate( firstDay ) ) / 86400000 ) + 1;
	const total        = entries.reduce( ( sum, [, seconds ] ) => sum + seconds, 0 );
	const longestDay   = Math.max( 0, ...entries.map( ( [, seconds ] ) => seconds ) );
	const week         = SumBetween( entries, weekStart, today );
	const thisMonth    = SumBetween( entries, monthStart, today );
	const streak       = CurrentStreak( days );
	const longest      = LongestStreak( entries );
	const practiceDays = entries.length;

	// Averages never divide by less than one week or month, so a new record is not blown up
	const weeks  = Math.max( 1, sinceStart / 7 );
	const months = Math.max( 1, sinceStart / 30.44 );

	// There is nothing to compare with until the record reaches back that far
	const hasLastWeek  = ( firstDay <= DayKey( lastEnd ) );
	const hasLastMonth = ( firstDay <= DayKey( prevEnd ) );

	const Plural = ( count ) => ( count === 1 ) ? `${ count } day` : `${ WithCommas( count ) } days`;

	return [
		[ 'Today', FormatDuration( SumBetween( entries, today, today ) ) ],
		[ 'This week', FormatDuration( week ) ],
		[ 'This month', FormatDuration( thisMonth ) ],
		[ 'Total', FormatDuration( total ) ],
		[ 'Average per practice day', FormatDuration( total / Math.max( 1, practiceDays ) ) ],
		[ 'Average per week', FormatDuration( total / weeks ) ],
		[ 'Average per month', FormatDuration( total / months ) ],
		[ 'Days practiced', `${ WithCommas( practiceDays ) } of ${ WithCommas( sinceStart ) }` ],
		[ 'Current streak', Plural( streak ) ],
		[ 'Longest streak', Plural( longest ) ],
		[ 'Longest day', FormatDuration( longestDay ) ],
		[ 'This year', FormatDuration( SumBetween( entries, new Date( year, 0, 1 ), today ) ) ],
		[ 'Week vs last, same days', ( hasLastWeek === true ) ? Difference( week, SumBetween( entries, lastStart, lastEnd ) ) : '–' ],
		[ 'Month vs last, same days', ( hasLastMonth === true ) ? Difference( thisMonth, SumBetween( entries, prevStart, prevEnd ) ) : '–' ]
	];
}

function ShowStats()
{
	const boxes = ReportStats().map( ( [ name, value ] ) =>
	{
		const box = MakeElement( 'div', 'stat' );

		box.append( MakeElement( 'span', 'stat-name', name ), MakeElement( 'span', 'stat-value', value ) );

		return box;
	} );

	document.getElementById( 'report-stats' ).replaceChildren( ...boxes );
}

// ---------- Calendar ----------

function MonthElement( year, month, days )
{
	const box    = MakeElement( 'div', 'month' );
	const today  = TodayKey();
	const offset = new Date( year, month, 1 ).getDay();
	const length = new Date( year, month + 1, 0 ).getDate();

	box.appendChild( MakeElement( 'h3', '', MONTH_NAMES[ month ] ) );

	for( const name of [ 'Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa' ] )
	{
		box.appendChild( MakeElement( 'span', 'week-day', name ) );
	}

	// Empty squares put the first of the month under its day of the week
	for( let i = 0; i < offset; i++ )
	{
		box.appendChild( MakeElement( 'span', '' ) );
	}

	for( let number = 1; number <= length; number++ )
	{
		const key  = DayKey( new Date( year, month, number ) );
		const cell = MakeElement( 'span', 'day', String( number ) );

		cell.dataset.day = key;

		if( key > today )
		{
			cell.classList.add( 'future' );
		}
		else if( ( key in days ) === true )
		{
			cell.classList.add( 'practiced' );
			cell.title = FormatDuration( days[ key ] );
		}

		if( key === today )
		{
			cell.classList.add( 'today' );
		}

		box.appendChild( cell );
	}

	return box;
}

// The bar with the button that shows or hides the older months
function MoreBar( count )
{
	const bar    = MakeElement( 'div', 'more-bar' );
	const button = document.createElement( 'button' );
	const months = ( count === 1 ) ? 'month' : 'months';
	const icon   = ( isCalendarExpanded === true ) ? 'chevron-up' : 'chevron-down';
	const label  = ( isCalendarExpanded === true ) ? 'Hide earlier months' : `Show ${ count } earlier ${ months }`;

	button.innerHTML = IconHtml( icon );
	button.append( label );

	button.addEventListener( 'click', () =>
	{
		isCalendarExpanded = ( isCalendarExpanded === false );
		ShowCalendar();
	} );

	bar.appendChild( button );

	return bar;
}

// Shows the first row of months, and the older ones only when asked for
function ShowMonths( parts )
{
	const [ firstRow, ...older ] = parts;
	const others                 = [ ...firstRow.children ].slice( 3 );

	// The rest of the current year goes under the button too
	if( others.length > 0 )
	{
		const grid = MakeElement( 'div', 'year-months' );

		grid.append( ...others );
		older.unshift( grid );
	}

	const count = older.reduce( ( sum, part ) => sum + part.querySelectorAll( '.month' ).length, 0 );
	const shown = [ firstRow ];

	if( count > 0 )
	{
		shown.push( MoreBar( count ) );

		if( isCalendarExpanded === true )
		{
			shown.push( ...older );
		}
	}

	document.getElementById( 'report-calendar' ).replaceChildren( ...shown );
}

// Changes on a new day, and when today gets its first second
function CurrentCalendarState()
{
	return `${ TodayKey() } ${ PracticedToday() > 0 }`;
}

// The current month comes first, then back in time to the first recorded month
function ShowCalendar()
{
	const entries = PracticeUpToToday();
	const days    = Object.fromEntries( entries );
	const first   = KeyDate( ( entries.length > 0 ) ? entries[ 0 ][ 0 ] : TodayKey() );
	const now     = new Date();
	const parts   = [];
	const date    = new Date( now.getFullYear(), now.getMonth(), 1 );

	let grid = null;
	let year = null;

	while( date >= new Date( first.getFullYear(), first.getMonth(), 1 ) )
	{
		if( date.getFullYear() !== year )
		{
			// The current year needs no label, each older one is announced
			if( year !== null )
			{
				parts.push( MakeElement( 'div', 'year-break', String( date.getFullYear() ) ) );
			}

			year = date.getFullYear();
			grid = MakeElement( 'div', 'year-months' );
			parts.push( grid );
		}

		grid.appendChild( MonthElement( year, date.getMonth(), days ) );
		date.setMonth( date.getMonth() - 1 );
	}

	ShowMonths( parts );

	calendarState = CurrentCalendarState();
}

// Called each second while the clock runs
// The calendar is only rebuilt when needed, rebuilding it would close an open tooltip
function UpdateReport()
{
	ShowStats();

	if( CurrentCalendarState() !== calendarState )
	{
		ShowCalendar();
	}
}

// ---------- Opening, closing and files ----------

function ShowReport( isOpen )
{
	document.querySelector( 'main' ).classList.toggle( 'reporting', isOpen );
	document.getElementById( 'report-button' ).setAttribute( 'aria-pressed', isOpen );

	if( isOpen === true )
	{
		isCalendarExpanded = false;

		ShowStats();
		ShowCalendar();

		window.scrollTo( 0, 0 );
	}
}

function ExportPractice()
{
	const data = {
		app      : STORAGE_KEY,
		version  : GetVersion(),
		practice : Object.fromEntries( Object.entries( LoadPractice() ).sort() ),
	};

	DownloadFile( data, `${ STORAGE_KEY }-practice-${ Timestamp() }.json` );
}

function ErasePractice()
{
	const seconds = Object.values( LoadPractice() );

	if( seconds.length === 0 )
	{
		alert( 'There is no practice time to erase' );
		return;
	}

	const total = FormatDuration( seconds.reduce( ( sum, value ) => sum + value, 0 ) );
	const word  = ( seconds.length === 1 ) ? 'day' : 'days';

	const isSure = confirm( `Erase all of your practice time, ${ total } over ${ WithCommas( seconds.length ) } ${ word }?\n\n`
							+ 'This cannot be undone. Export it first if you want to keep a copy.' );


	if( isSure === false )
	{
		return;
	}

	// A running clock would start a new record at once, so it goes back to 0:00 first
	ResetClock();

	try
	{
		localStorage.removeItem( PRACTICE_KEY );
	}
	catch { }

	ShowStats();
	ShowCalendar();
	ShowTooltip();
}

// Also accepts a full backup, only its practice time is used here
async function ImportPractice( file )
{
	let data = null;

	try
	{
		data = JSON.parse( await file.text() );
	}
	catch { }

	if( ( data?.app !== STORAGE_KEY )
		|| ( data.practice === undefined ) )
	{
		alert( 'That file has no Pocket Triads practice time' );
		return;
	}

	const summary = MergePractice( data.practice );

	ShowStats();
	ShowCalendar();
	ShowTooltip();

	alert( summary );
}

function ConnectReportControls()
{
	const picker = document.getElementById( 'practice-file' );

	OnClick( 'report-button',          () => ShowReport( IsReportOpen() === false ) );
	OnClick( 'practice-export-button', ExportPractice );
	OnClick( 'practice-import-button', () => picker.click() );
	OnClick( 'practice-erase-button',  ErasePractice );

	picker.addEventListener( 'change', () =>
	{
		if( picker.files[ 0 ] !== undefined )
		{
			ImportPractice( picker.files[ 0 ] );
		}

		picker.value = '';    // so the same file can be chosen again
	} );

	window.addEventListener( 'keydown', ( event ) =>
	{
		// Alt and R opens or closes the report
		if( ( event.code !== 'KeyR' )
			|| ( event.altKey   === false )
			|| ( event.shiftKey === true )
			|| ( event.ctrlKey  === true )
			|| ( event.metaKey  === true )
			|| ( IsDialogOpen() === true ) )
		{
			return;
		}

		// Alt with a letter can type a symbol on a Mac, so this stops that
		event.preventDefault();

		if( event.repeat === false )
		{
			ShowReport( IsReportOpen() === false );
		}
	}, true );

	// The time of today may have grown since the calendar was drawn
	document.getElementById( 'report-calendar' ).addEventListener( 'mouseover', ( event ) =>
	{
		const cell = event.target.closest( '.day.today.practiced' );

		if( cell !== null )
		{
			cell.title = FormatDuration( PracticedToday() );
		}
	} );
}
